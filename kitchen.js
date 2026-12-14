import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth,
  signInWithCustomToken,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  updateDoc,
  onSnapshot,
  query,
  orderBy
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';

const KITCHEN_APP_NAME = 'kitchenStaffPortal';
const VERCEL_STAFF_AUTH_URL = 'https://campuscanteenvishh.vercel.app/api/staff-auth';
const SOUND_PREF_KEY = 'sves_kitchen_sound_enabled';
const KITCHEN_AUTH_FLAG_KEY = 'sves_kitchen_staff_unlocked';
const KITCHEN_CUTOFF_KEY = 'sves_kitchen_board_cutoff_ms';
const KITCHEN_RESET_EPOCH_MS = 1797260071742;

function getKitchenCutoffMs() {
  const stored = Number(localStorage.getItem(KITCHEN_CUTOFF_KEY) || 0);
  return Math.max(getStartOfTodayMs(), KITCHEN_RESET_EPOCH_MS, Number.isFinite(stored) ? stored : 0);
}

const kitchenApp = isFirebaseConfigured()
  ? getApps().find((a) => a.name === KITCHEN_APP_NAME) || initializeApp(firebaseConfig, KITCHEN_APP_NAME)
  : null;
const kitchenAuth = kitchenApp ? getAuth(kitchenApp) : null;
const kitchenDb = kitchenApp ? getFirestore(kitchenApp) : null;

const EYE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;

let isUnlocked = false;
let isSubmittingPin = false;
let pinDraft = '';
let pinError = '';
let activeTab = 'confirmed';
let orders = [];
let unsubscribeOrders = null;
let hasInitialSnapshot = false;
let knownOrderIds = new Set();
let soundEnabled = localStorage.getItem(SOUND_PREF_KEY) !== 'false';
let updatingOrderIds = new Set();
const studentProfileCache = new Map();
let audioCtx = null;

function formatMoney(amount) {
  return `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;
}

function formatClock(ms) {
  const num = Number(ms);
  if (!Number.isFinite(num) || num <= 0) return '--:--';
  return new Date(num).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function getOrderCreatedMs(order) {
  if (!order) return 0;
  const raw = order.createdAt;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (raw && typeof raw.toMillis === 'function') return raw.toMillis();
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function getStartOfTodayMs() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.getTime();
}

function normalizeKitchenStage(order) {
  const status = String((order && order.status) || '').trim();
  if (status === 'Picked Up' || status === 'Approved & Picked Up' || status === 'Completed') {
    return 'pickedup';
  }
  if (status === 'Order Ready' || status === 'Ready for Pickup') {
    return 'ready';
  }
  if (status === 'Being Prepared' || status === 'Preparing') {
    return 'preparing';
  }
  return 'confirmed';
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 3000);
}

function unlockAudioContext() {
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) audioCtx = new AudioCtor();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  } catch {
    // Ignore browser audio restrictions
  }
}

function playNewOrderChime() {
  if (!soundEnabled) return;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) audioCtx = new AudioCtor();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.2, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.34);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
  } catch {
    // Ignore if audio context not permitted yet
  }
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function authenticateStaffPin(pin) {
  let res;
  try {
    res = await fetch(VERCEL_STAFF_AUTH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
  } catch (err) {
    const isLocalHost =
      window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
    if (isLocalHost) {
      try {
        res = await fetch('/api/staff-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin })
        });
      } catch {
        throw new Error('Could not reach the staff authentication server (/api/staff-auth). Please try again.');
      }
    } else {
      throw new Error(
        err && err.message && err.message !== 'Load failed'
          ? err.message
          : 'Could not reach the staff authentication server (/api/staff-auth). Please try again.'
      );
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok || !data.customToken) {
    throw new Error(data.error || 'Incorrect Staff PIN.');
  }
  return data;
}

async function resolveMissingStudentNames(orderList) {
  if (!kitchenDb || !isUnlocked) return;
  const uidsToFetch = [];
  for (const order of orderList) {
    if (order && order.uid && !order.studentName && !order.customerName) {
      if (!studentProfileCache.has(order.uid)) {
        studentProfileCache.set(order.uid, null);
        uidsToFetch.push(order.uid);
      }
    }
  }
  if (!uidsToFetch.length) return;

  let didUpdate = false;
  await Promise.all(
    uidsToFetch.map(async (uid) => {
      try {
        const snap = await getDoc(doc(kitchenDb, 'users', uid));
        if (snap.exists()) {
          const data = snap.data() || {};
          studentProfileCache.set(uid, {
            name: data.name || '',
            campusId: data.campusId || ''
          });
          didUpdate = true;
        }
      } catch {
        // Keep null cache entry if lookup unavailable
      }
    })
  );

  if (didUpdate && isUnlocked) {
    render();
  }
}

function subscribeToAllOrders() {
  if (!kitchenDb) return;
  if (unsubscribeOrders) {
    unsubscribeOrders();
    unsubscribeOrders = null;
  }

  hasInitialSnapshot = false;
  knownOrderIds = new Set();

  const ordersQuery = query(collection(kitchenDb, 'orders'), orderBy('createdAt', 'desc'));
  unsubscribeOrders = onSnapshot(
    ordersQuery,
    (snapshot) => {
      const cutoffMs = getKitchenCutoffMs();
      const nextOrders = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((o) => getOrderCreatedMs(o) >= cutoffMs);
      const newlyArrived = [];

      for (const ord of nextOrders) {
        if (hasInitialSnapshot && !knownOrderIds.has(ord.id) && normalizeKitchenStage(ord) === 'confirmed') {
          newlyArrived.push(ord);
        }
        knownOrderIds.add(ord.id);
      }
      hasInitialSnapshot = true;

      orders = nextOrders;
      if (newlyArrived.length > 0) {
        playNewOrderChime();
        showToast(
          newlyArrived.length === 1
            ? `New Order #${newlyArrived[0].id} received!`
            : `${newlyArrived.length} new orders received!`
        );
      }

      render();
      resolveMissingStudentNames(nextOrders);
    },
    (err) => {
      console.error('Kitchen Firestore orders listener error:', err);
      showToast(err && err.message ? err.message : 'Unable to stream live orders.');
    }
  );
}

function getStudentDisplay(order) {
  const cached = order.uid ? studentProfileCache.get(order.uid) : null;
  const studentName =
    order.studentName || order.customerName || (cached && cached.name) || 'Campus Student';
  const rollNumber = order.campusId || (cached && cached.campusId) || 'CAMPUS';
  return { studentName, rollNumber };
}

function renderPaymentBadge(order) {
  const txId = String(order.transactionId || '').trim();
  const method = String(order.paymentMethod || '').trim();
  const isRazorpay = txId.startsWith('pay_') || /razorpay/i.test(method);

  if (isRazorpay) {
    return `
      <div class="kitchen-pay-row">
        <span class="kitchen-pay-badge is-razorpay">${escapeHtml(method || 'Razorpay')}</span>
        <span class="kitchen-pay-id">Payment ID: <code>${escapeHtml(txId || 'N/A')}</code></span>
      </div>
    `;
  }

  return `
    <div class="kitchen-pay-row">
      <span class="kitchen-pay-badge is-wallet">${escapeHtml(method || 'Campus Wallet')}</span>
      ${txId ? `<span class="kitchen-pay-id">Ref: <code>${escapeHtml(txId)}</code></span>` : ''}
    </div>
  `;
}

function renderActionButton(order, stage) {
  const isBusy = updatingOrderIds.has(order.id);
  if (stage === 'confirmed') {
    return `
      <button
        type="button"
        class="btn kitchen-espresso-btn kitchen-action-btn"
        data-kitchen-action="prepare"
        data-order-id="${escapeHtml(order.id)}"
        ${isBusy ? 'disabled' : ''}
      >
        ${isBusy ? 'Updating...' : 'Accept & Start Preparing'}
      </button>
    `;
  }
  if (stage === 'preparing') {
    return `
      <button
        type="button"
        class="btn kitchen-espresso-btn kitchen-action-btn"
        data-kitchen-action="ready"
        data-order-id="${escapeHtml(order.id)}"
        ${isBusy ? 'disabled' : ''}
      >
        ${isBusy ? 'Updating...' : 'Mark Order Ready'}
      </button>
    `;
  }
  if (stage === 'ready') {
    return `
      <button
        type="button"
        class="btn kitchen-espresso-btn kitchen-action-btn"
        data-kitchen-action="pickup"
        data-order-id="${escapeHtml(order.id)}"
        ${isBusy ? 'disabled' : ''}
      >
        ${isBusy ? 'Confirming...' : 'Confirm Handover'}
      </button>
    `;
  }
  const pickedTime = order.approvedAt ? formatClock(order.approvedAt) : formatClock(getOrderCreatedMs(order));
  return `<span class="status-pill approved">Picked Up · ${pickedTime}</span>`;
}

function renderLoginGate() {
  return `
    <section class="kitchen-gate-wrap">
      <div class="kitchen-gate-card">
        <div class="kitchen-gate-crest">
          <img src="./assets/vishnu-logo.png" alt="Sri Vishnu Educational Society" />
        </div>
        <p class="eyebrow">CANTEEN COUNTER OPERATIONS</p>
        <h1>Staff Kitchen Portal</h1>
        <p class="form-sub">
          Enter the Kitchen Staff PIN to unlock the live order queue, audio alerts, and order handover controls.
        </p>

        ${pinError ? `<div class="auth-alert error" role="alert"><span>${escapeHtml(pinError)}</span></div>` : ''}

        <form id="kitchen-pin-form">
          <div class="field-group">
            <label for="kitchen-pin-input">Staff Access PIN</label>
            <div class="password-input-wrap">
              <input
                id="kitchen-pin-input"
                class="text-input"
                type="password"
                autocomplete="current-password"
                placeholder="Enter Staff PIN"
                value="${escapeHtml(pinDraft)}"
                required
              />
              <button
                type="button"
                id="kitchen-pin-toggle"
                class="password-toggle-btn"
                aria-label="Show PIN"
                aria-pressed="false"
                title="Show PIN"
              >
                ${EYE_ICON}
              </button>
            </div>
          </div>

          <button
            type="submit"
            id="kitchen-pin-submit"
            class="btn kitchen-espresso-btn btn-lg"
            style="width: 100%;"
            ${isSubmittingPin ? 'disabled' : ''}
          >
            ${isSubmittingPin ? 'Unlocking...' : 'Unlock Kitchen Dashboard'}
          </button>
        </form>
      </div>
    </section>
  `;
}

function renderDashboard() {
  const startOfToday = getStartOfTodayMs();
  const todaysOrders = orders.filter((o) => getOrderCreatedMs(o) >= startOfToday);
  const todaysRevenue = todaysOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  const grouped = {
    confirmed: [],
    preparing: [],
    ready: [],
    pickedup: []
  };

  for (const order of orders) {
    grouped[normalizeKitchenStage(order)].push(order);
  }

  const activeInKitchenCount = grouped.confirmed.length + grouped.preparing.length;
  const readyCount = grouped.ready.length;

  const tabs = [
    { id: 'confirmed', label: 'New / Confirmed', count: grouped.confirmed.length },
    { id: 'preparing', label: 'Being Prepared', count: grouped.preparing.length },
    { id: 'ready', label: 'Order Ready', count: grouped.ready.length },
    { id: 'pickedup', label: 'Picked Up', count: grouped.pickedup.length }
  ];

  const currentOrders = grouped[activeTab] || [];

  return `
    <div class="menu-header-bar kitchen-top-bar">
      <div>
        <p class="eyebrow">LAKE VIEW CANTEEN · LIVE KITCHEN QUEUE</p>
        <h1>Kitchen Order Dashboard</h1>
      </div>
      <div class="kitchen-live-pill">
        <span class="status-dot"></span>
        <span>Real-Time Sync Active</span>
      </div>
    </div>

    <section class="kitchen-stats-grid" aria-label="Today's Live Kitchen Statistics">
      <div class="kitchen-stat-card">
        <div class="metric-label">Today's Orders</div>
        <div class="kitchen-stat-val">${todaysOrders.length}</div>
      </div>
      <div class="kitchen-stat-card">
        <div class="metric-label">Active in Kitchen</div>
        <div class="kitchen-stat-val">${activeInKitchenCount}</div>
      </div>
      <div class="kitchen-stat-card">
        <div class="metric-label">Ready for Pickup</div>
        <div class="kitchen-stat-val" style="color: #047857;">${readyCount}</div>
      </div>
      <div class="kitchen-stat-card">
        <div class="metric-label">Today's Revenue</div>
        <div class="kitchen-stat-val">${formatMoney(todaysRevenue)}</div>
      </div>
    </section>

    <div class="kitchen-tabs-bar" role="tablist" aria-label="Order queue stages">
      ${tabs
        .map(
          (tab) => `
          <button
            type="button"
            role="tab"
            aria-selected="${activeTab === tab.id ? 'true' : 'false'}"
            class="kitchen-tab-btn ${activeTab === tab.id ? 'active' : ''}"
            data-kitchen-tab="${tab.id}"
          >
            <span>${tab.label}</span>
            <span class="kitchen-tab-count">${tab.count}</span>
          </button>
        `
        )
        .join('')}
    </div>

    ${currentOrders.length === 0
      ? `
        <div class="empty-state">
          <h3>No orders in "${escapeHtml((tabs.find((t) => t.id === activeTab) || {}).label || activeTab)}"</h3>
          <p>Incoming prepaid campus orders will appear here automatically with a chime alert.</p>
        </div>
      `
      : `
        <div class="kitchen-orders-grid">
          ${currentOrders
            .map((order) => {
              const stage = normalizeKitchenStage(order);
              const createdMs = getOrderCreatedMs(order);
              const { studentName, rollNumber } = getStudentDisplay(order);
              const items = Array.isArray(order.items) ? order.items : [];
              const statusBadgeText =
                stage === 'confirmed'
                  ? 'Order Confirmed'
                  : stage === 'preparing'
                    ? 'Being Prepared'
                    : stage === 'ready'
                      ? 'Order Ready'
                      : 'Picked Up';
              const statusBadgeClass =
                stage === 'confirmed'
                  ? 'paid'
                  : stage === 'preparing'
                    ? 'preparing'
                    : stage === 'ready'
                      ? 'ready'
                      : 'approved';

              return `
                <article class="order-card kitchen-order-card">
                  <div class="order-card-head">
                    <div>
                      <div class="order-code">Token #${escapeHtml(order.id)}</div>
                      <div class="kitchen-student-meta">
                        <strong>${escapeHtml(studentName)}</strong> · Roll No: <strong>${escapeHtml(rollNumber)}</strong>
                      </div>
                    </div>
                    <span class="status-pill ${statusBadgeClass}">${statusBadgeText}</span>
                  </div>

                  <div class="kitchen-order-submeta">
                    <span>Placed: <strong>${formatClock(createdMs)}</strong></span>
                    <span>·</span>
                    <span>${escapeHtml(order.slotLabel || 'ASAP')}</span>
                    <span>·</span>
                    <span>${escapeHtml(order.counter || 'Counter A · Lake View')}</span>
                  </div>

                  <ul class="order-items-list kitchen-items-list">
                    ${items
                      .map(
                        (item) => `
                        <li>
                          <span><strong>${Number(item.qty) || 1}×</strong> ${escapeHtml(item.name)}</span>
                          <span>${formatMoney((Number(item.price) || 0) * (Number(item.qty) || 1))}</span>
                        </li>
                      `
                      )
                      .join('')}
                  </ul>

                  ${renderPaymentBadge(order)}

                  <div class="kitchen-card-footer">
                    <div class="kitchen-order-total">
                      <span>Order Total</span>
                      <strong>${formatMoney(order.total)}</strong>
                    </div>
                    ${renderActionButton(order, stage)}
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>
      `}
  `;
}

function updateHeaderControls() {
  const clockEl = document.getElementById('kitchen-clock');
  if (clockEl) clockEl.textContent = formatClock(Date.now());

  const logoutBtn = document.getElementById('kitchen-logout-btn');
  if (logoutBtn) {
    logoutBtn.classList.toggle('hidden', !isUnlocked);
  }

  const soundBtn = document.getElementById('kitchen-sound-btn');
  if (soundBtn) {
    soundBtn.textContent = soundEnabled ? 'Sound On' : 'Muted';
    soundBtn.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
  }
}

function render() {
  updateHeaderControls();
  const main = document.getElementById('kitchen-main');
  if (!main) return;
  main.innerHTML = isUnlocked ? renderDashboard() : renderLoginGate();
}

async function handleOrderStatusTransition(orderId, action) {
  if (!kitchenDb || !orderId || updatingOrderIds.has(orderId)) return;

  const statusMap = {
    prepare: { status: 'Being Prepared', toast: `Order #${orderId} moved to Being Prepared` },
    ready: { status: 'Order Ready', toast: `Order #${orderId} marked Order Ready!` },
    pickup: { status: 'Picked Up', toast: `Order #${orderId} handed over & Picked Up!` }
  };
  const next = statusMap[action];
  if (!next) return;

  updatingOrderIds.add(orderId);
  render();

  try {
    const patch = { status: next.status };
    if (next.status === 'Picked Up') {
      patch.approvedAt = Date.now();
    }
    await updateDoc(doc(kitchenDb, 'orders', orderId), patch);
    showToast(next.toast);
  } catch (err) {
    console.error('Failed to update kitchen order status:', err);
    showToast(err && err.message ? err.message : 'Unable to update order status.');
  } finally {
    updatingOrderIds.delete(orderId);
    render();
  }
}

document.addEventListener('click', async (e) => {
  const tabBtn = e.target.closest('[data-kitchen-tab]');
  if (tabBtn) {
    activeTab = tabBtn.dataset.kitchenTab || 'confirmed';
    render();
    return;
  }

  const actionBtn = e.target.closest('[data-kitchen-action]');
  if (actionBtn) {
    unlockAudioContext();
    await handleOrderStatusTransition(actionBtn.dataset.orderId, actionBtn.dataset.kitchenAction);
    return;
  }

  if (e.target.id === 'kitchen-pin-toggle' || e.target.closest('#kitchen-pin-toggle')) {
    const input = document.getElementById('kitchen-pin-input');
    const toggle = document.getElementById('kitchen-pin-toggle');
    if (input && toggle) {
      const showing = input.type === 'password';
      input.type = showing ? 'text' : 'password';
      toggle.innerHTML = showing ? EYE_OFF_ICON : EYE_ICON;
      toggle.setAttribute('aria-label', showing ? 'Hide PIN' : 'Show PIN');
      toggle.setAttribute('aria-pressed', showing ? 'true' : 'false');
      input.focus();
    }
    return;
  }

  if (e.target.id === 'kitchen-sound-btn') {
    soundEnabled = !soundEnabled;
    localStorage.setItem(SOUND_PREF_KEY, String(soundEnabled));
    if (soundEnabled) {
      unlockAudioContext();
      playNewOrderChime();
    }
    updateHeaderControls();
    showToast(soundEnabled ? 'Kitchen order chimes enabled' : 'Kitchen order chimes muted');
    return;
  }

  if (e.target.id === 'kitchen-logout-btn') {
    if (unsubscribeOrders) {
      unsubscribeOrders();
      unsubscribeOrders = null;
    }
    isUnlocked = false;
    orders = [];
    pinDraft = '';
    pinError = '';
    localStorage.removeItem(KITCHEN_AUTH_FLAG_KEY);
    if (kitchenAuth && kitchenAuth.currentUser) {
      await signOut(kitchenAuth).catch(() => {});
    }
    render();
    showToast('Signed out of Kitchen Portal');
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'kitchen-pin-input') {
    pinDraft = e.target.value;
    if (pinError) {
      pinError = '';
      document.querySelectorAll('.kitchen-gate-card .auth-alert.error').forEach((el) => el.remove());
    }
  }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'kitchen-pin-form') return;
  e.preventDefault();
  if (isSubmittingPin) return;

  isSubmittingPin = true;
  pinError = '';
  unlockAudioContext();

  try {
    const pinInput = document.getElementById('kitchen-pin-input');
    const submittedPin = String(pinInput ? pinInput.value : '').trim();
    pinDraft = pinInput ? pinInput.value : submittedPin;

    if (!submittedPin) {
      pinError = 'Please enter the Staff Access PIN.';
      return;
    }

    if (!isFirebaseConfigured() || !kitchenAuth || !kitchenDb) {
      pinError = 'Firebase is not configured.';
      return;
    }

    render();
    const authData = await authenticateStaffPin(submittedPin);
    await signInWithCustomToken(kitchenAuth, authData.customToken);
    localStorage.setItem(KITCHEN_AUTH_FLAG_KEY, 'true');
    isUnlocked = true;
    pinDraft = '';
    pinError = '';
    subscribeToAllOrders();
    showToast('Kitchen Staff Dashboard unlocked');
  } catch (err) {
    pinError = err && err.message ? err.message : 'Unable to unlock Kitchen Dashboard.';
  } finally {
    isSubmittingPin = false;
    render();
  }
});

if (kitchenAuth) {
  onAuthStateChanged(kitchenAuth, async (user) => {
    if (isSubmittingPin) return;
    if (user && localStorage.getItem(KITCHEN_AUTH_FLAG_KEY) === 'true') {
      try {
        const tokenResult = await user.getIdTokenResult();
        if (tokenResult && (tokenResult.claims.staff || tokenResult.claims.admin)) {
          isUnlocked = true;
          subscribeToAllOrders();
          render();
          return;
        }
      } catch {
        // Fallback to PIN gate if token check fails
      }
    }
    if (!user && isUnlocked) {
      isUnlocked = false;
      orders = [];
      if (unsubscribeOrders) {
        unsubscribeOrders();
        unsubscribeOrders = null;
      }
      render();
    }
  });
}

setInterval(updateHeaderControls, 20000);
render();
