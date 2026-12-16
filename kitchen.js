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
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  orderBy,
  runTransaction,
  increment,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';
import { DISHES } from './data.js';

const KITCHEN_APP_NAME = 'kitchenStaffPortal';
const VERCEL_API_BASE = 'https://campuscanteenvishh.vercel.app';
const SOUND_PREF_KEY = 'sves_kitchen_sound_enabled';
const KITCHEN_AUTH_FLAG_KEY = 'sves_kitchen_staff_unlocked';
const KITCHEN_CUTOFF_KEY = 'sves_kitchen_board_cutoff_ms';
const KITCHEN_RESET_EPOCH_MS = 1797260071742;

const kitchenApp = isFirebaseConfigured()
  ? getApps().find((a) => a.name === KITCHEN_APP_NAME) || initializeApp(firebaseConfig, KITCHEN_APP_NAME)
  : null;
const kitchenAuth = kitchenApp ? getAuth(kitchenApp) : null;
const kitchenDb = kitchenApp ? getFirestore(kitchenApp) : null;

const EYE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
const SEARCH_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
const CLOCK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`;
const CHECK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;
const X_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
const QR_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M19 14v3"/><path d="M14 19h7"/></svg>`;

let isUnlocked = false;
let isSubmittingPin = false;
let pinDraft = '';
let pinError = '';
let activeTab = 'incoming';
let orders = [];
let unsubscribeOrders = null;
let unsubscribeKitchenSettings = null;
let hasInitialSnapshot = false;
let knownOrderIds = new Set();
let soundEnabled = localStorage.getItem(SOUND_PREF_KEY) !== 'false';
let liveKitchenWaitMinutes = 10;
let updatingOrderIds = new Set();
const studentProfileCache = new Map();
const draftPrepMinutesByOrder = new Map();
const expandedPrepOrderIds = new Set();
let tabSearchOpen = false;
let tabSearchQuery = '';
let menuAvailability = {};
let unsubscribeMenuAvailability = null;
let isMenuStockModalOpen = false;
let menuStockSearchQuery = '';
const menuSavingDishIds = new Set();
const draftAvailableFromByDish = new Map();

// User Complaints & Bug Reports State
let complaintsList = [];
let bugReportsList = [];
let unsubscribeComplaints = null;
let unsubscribeBugReports = null;
let isComplaintsModalOpen = false;
let isBugsModalOpen = false;
let complaintsFilter = 'Open';
let bugsFilter = 'Open';
const ticketUpdatingIds = new Set();

// New Order Ringing Alert Modal State
let activeAlertOrderId = null;
let alertQueue = [];
let alertModalPrepMinutes = 10;
let isAlertActionSubmitting = false;
let alertRepeatTimer = null;

// Refund Reason Modal State
let refundModalState = null; // { orderId, targetStatus, reason, customReason, submitting, error }

// QR Scanner Modal State
let isQrScannerOpen = false;
let qrScannerInstance = null;
let qrScanFeedback = null; // { type: 'success' | 'error', title, message }
let isProcessingScan = false;

// Always-On Docked QR Camera State
let alwaysOnCameraEnabled = false;
let dockedQrInstance = null;
let dockedScanFeedback = null;
let dockedIsProcessing = false;
const lastScanTimestampByToken = new Map();
const SCAN_COOLDOWN_MS = 3000;

let audioCtx = null;
let masterCompressor = null;
let masterAudioGain = null;
let bellAudioEl = null;
let bellBlobUrl = '';

function getStartOfTodayMs() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.getTime();
}

function getKitchenCutoffMs() {
  const stored = Number(localStorage.getItem(KITCHEN_CUTOFF_KEY) || 0);
  return Math.max(getStartOfTodayMs(), KITCHEN_RESET_EPOCH_MS, Number.isFinite(stored) ? stored : 0);
}

function formatMoney(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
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

function getOrderTotal(order) {
  return Number((order && (order.totalAmount !== undefined ? order.totalAmount : order.total)) || 0);
}

function getOrderPrepMinutes(order) {
  const raw = Number((order && (order.approxPrepMinutes ?? order.waitMinutes)) || 10);
  return Math.max(1, Math.min(180, Math.round(Number.isFinite(raw) ? raw : 10)));
}

function getOrderEstimatedReadyMs(order) {
  const raw = Number((order && (order.estimatedReadyAt || order.arrivalTimeMs)) || 0);
  if (Number.isFinite(raw) && raw > 0) return raw;
  return (getOrderCreatedMs(order) || Date.now()) + getOrderPrepMinutes(order) * 60000;
}

function isRazorpayOrder(order) {
  if (!order) return false;
  const txId = String(order.razorpayPaymentId || order.transactionId || '').trim();
  const method = String(order.paymentMethod || '').trim().toLowerCase();
  return method === 'razorpay' || method.includes('razorpay') || txId.startsWith('pay_');
}

function normalizeKitchenStage(order) {
  const status = String((order && order.status) || '').trim();
  if (status === 'Rejected' || status === 'Cancelled') return 'cancelled';
  if (status === 'Picked Up' || status === 'Approved & Picked Up' || status === 'Completed') return 'pickedup';
  if (status === 'Order Ready' || status === 'Ready for Pickup') return 'ready';
  if (status === 'Being Prepared' || status === 'Preparing') return 'preparing';
  return 'incoming';
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 3200);
}

// ==========================================
// Loud Web Audio Engine (Safari, Chrome & Brave)
// ==========================================
function ensureBellAudioFallbackEl() {
  if (bellAudioEl) return bellAudioEl;
  try {
    const sampleRate = 22050;
    const durationSec = 0.85;
    const totalSamples = Math.floor(sampleRate * durationSec);
    const buffer = new ArrayBuffer(44 + totalSamples * 2);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i += 1) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + totalSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, totalSamples * 2, true);

    const notes = [
      { freq: 880, start: 0.0, dur: 0.34 },
      { freq: 1175, start: 0.19, dur: 0.36 },
      { freq: 1568, start: 0.38, dur: 0.45 }
    ];

    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / sampleRate;
      let sample = 0;
      for (const n of notes) {
        if (t >= n.start && t <= n.start + n.dur) {
          const dt = t - n.start;
          const env = Math.min(1, dt / 0.012) * Math.exp(-5.8 * dt);
          sample += env * (0.62 * Math.sin(2 * Math.PI * n.freq * dt) + 0.25 * Math.sin(2 * Math.PI * n.freq * 2 * dt));
        }
      }
      const clamped = Math.max(-0.92, Math.min(0.92, sample * 0.85));
      view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
    }

    bellBlobUrl = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
    bellAudioEl = new Audio(bellBlobUrl);
    bellAudioEl.preload = 'auto';
    bellAudioEl.volume = 1.0;
    return bellAudioEl;
  } catch {
    return null;
  }
}

function playWavBellFallback() {
  if (!soundEnabled) return;
  try {
    const el = ensureBellAudioFallbackEl();
    if (!el) return;
    el.muted = false;
    el.volume = 1.0;
    el.currentTime = 0;
    el.play().catch(() => {});
  } catch {
    // Ignore HTML5 audio fallback error
  }
}

function ensureAudioGraph() {
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtor();
    audioCtx.onstatechange = () => {
      updateHeaderControls();
    };
  }
  if (!masterCompressor || masterCompressor.context !== audioCtx) {
    // Gentle peak limiter (-3 dBFS) so loud bell preserves full 0.85 gain without crushing volume
    masterCompressor = audioCtx.createDynamicsCompressor();
    masterCompressor.threshold.setValueAtTime(-3, audioCtx.currentTime);
    masterCompressor.knee.setValueAtTime(6, audioCtx.currentTime);
    masterCompressor.ratio.setValueAtTime(4, audioCtx.currentTime);
    masterCompressor.attack.setValueAtTime(0.002, audioCtx.currentTime);
    masterCompressor.release.setValueAtTime(0.12, audioCtx.currentTime);

    masterAudioGain = audioCtx.createGain();
    masterAudioGain.gain.setValueAtTime(0.85, audioCtx.currentTime);

    masterCompressor.connect(masterAudioGain);
    masterAudioGain.connect(audioCtx.destination);
  }
  return audioCtx;
}

function getAudioOutputNode() {
  const ctx = ensureAudioGraph();
  return masterCompressor || (ctx ? ctx.destination : null);
}

function unlockAudioContext() {
  try {
    const ctx = ensureAudioGraph();
    if (ctx && ctx.state !== 'running') {
      const resumePromise = ctx.resume();
      if (resumePromise && typeof resumePromise.then === 'function') {
        resumePromise
          .then(() => {
            updateHeaderControls();
          })
          .catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.02);
    }
    const el = ensureBellAudioFallbackEl();
    if (el && el.paused && !el._unlocked) {
      el.muted = true;
      el.play()
        .then(() => {
          el.pause();
          el.currentTime = 0;
          el.muted = false;
          el._unlocked = true;
        })
        .catch(() => {
          el.muted = false;
        });
    }
    updateHeaderControls();
  } catch {
    // Ignore browser audio errors
  }
}

function scheduleBellNotes(ctx, output) {
  const base = ctx.currentTime + 0.01;
  // Loud 3-note ascending bell (880Hz -> 1175Hz -> 1568Hz) routed through DynamicsCompressorNode (0.85 gain)
  const notes = [880, 1175, 1568];
  const stepOffsets = [0, 0.19, 0.38];

  notes.forEach((freq, idx) => {
    const startAt = base + stepOffsets[idx];
    [1, 2].forEach((harmonic, hIdx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = hIdx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * harmonic, startAt);
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.linearRampToValueAtTime(hIdx === 0 ? 0.78 : 0.32, startAt + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.42);
      osc.connect(gain);
      gain.connect(output);
      osc.start(startAt);
      osc.stop(startAt + 0.44);
    });
  });
}

function playLoudKitchenBell() {
  if (!soundEnabled) return;
  try {
    const ctx = ensureAudioGraph();
    const output = getAudioOutputNode();
    if (!ctx || !output) {
      playWavBellFallback();
      return;
    }
    if (ctx.state === 'running') {
      scheduleBellNotes(ctx, output);
      return;
    }
    ctx
      .resume()
      .then(() => {
        updateHeaderControls();
        if (ctx.state === 'running') {
          scheduleBellNotes(ctx, output);
        } else {
          playWavBellFallback();
        }
      })
      .catch(() => {
        playWavBellFallback();
      });
  } catch {
    playWavBellFallback();
  }
}

function startRepeatingLoudAlert() {
  stopRepeatingLoudAlert();
  if (!soundEnabled) return;
  playLoudKitchenBell();
  alertRepeatTimer = setInterval(() => {
    if (!activeAlertOrderId || !soundEnabled) {
      stopRepeatingLoudAlert();
      return;
    }
    playLoudKitchenBell();
  }, 2500);
}

function stopRepeatingLoudAlert() {
  if (alertRepeatTimer) {
    clearInterval(alertRepeatTimer);
    alertRepeatTimer = null;
  }
}

function playQrSuccessChime() {
  if (!soundEnabled) return;
  try {
    const ctx = ensureAudioGraph();
    const output = getAudioOutputNode();
    if (!ctx || !output) return;
    const trigger = () => {
      const now = ctx.currentTime + 0.01;
      [880, 1175, 1568].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.001, now + i * 0.08);
        gain.gain.linearRampToValueAtTime(0.65, now + i * 0.08 + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.24);
        osc.connect(gain);
        gain.connect(output);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.26);
      });
    };
    if (ctx.state === 'running') trigger();
    else ctx.resume().then(trigger).catch(() => {});
  } catch { }
}

function playQrBlockedBuzz() {
  if (!soundEnabled) return;
  try {
    const ctx = ensureAudioGraph();
    const output = getAudioOutputNode();
    if (!ctx || !output) return;
    const trigger = () => {
      const now = ctx.currentTime + 0.01;
      [220, 175].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + i * 0.18);
        gain.gain.setValueAtTime(0.001, now + i * 0.18);
        gain.gain.linearRampToValueAtTime(0.5, now + i * 0.18 + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 0.2);
        osc.connect(gain);
        gain.connect(output);
        osc.start(now + i * 0.18);
        osc.stop(now + i * 0.18 + 0.22);
      });
    };
    if (ctx.state === 'running') trigger();
    else ctx.resume().then(trigger).catch(() => {});
  } catch { }
}

// Unlock audio safely on touchstart, pointerdown, or click anywhere on the page
function safeGestureAudioUnlock() {
  try {
    if (!audioCtx || audioCtx.state !== 'running') {
      unlockAudioContext();
    }
  } catch {
    // Isolate audio unlock errors on mobile Safari/Chrome
  }
}

document.addEventListener('touchstart', safeGestureAudioUnlock, { capture: true, passive: true });
document.addEventListener('pointerdown', safeGestureAudioUnlock, { capture: true, passive: true });
document.addEventListener('click', safeGestureAudioUnlock, { capture: true, passive: true });

// ==========================================
// Staff Authentication & Live Settings Sync
// ==========================================
async function authenticateStaffPin(pin) {
  let res;
  try {
    res = await fetch(`${VERCEL_API_BASE}/api/staff-auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
  } catch (err) {
    const isLocalHost =
      window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
    if (isLocalHost) {
      res = await fetch('/api/staff-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin })
      });
    } else {
      throw new Error(
        err && err.message && err.message !== 'Load failed'
          ? err.message
          : 'Could not reach the staff authentication server (/api/staff-auth).'
      );
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok || !data.customToken) {
    throw new Error(data.error || 'Incorrect Staff PIN.');
  }
  return data;
}

function subscribeToKitchenSettings() {
  if (!kitchenDb) return;
  if (unsubscribeKitchenSettings) {
    unsubscribeKitchenSettings();
    unsubscribeKitchenSettings = null;
  }
  unsubscribeKitchenSettings = onSnapshot(
    doc(kitchenDb, 'kitchenSettings', 'live'),
    (snap) => {
      if (snap.exists()) {
        const mins = Number(snap.data().approxWaitMinutes);
        if (Number.isFinite(mins) && mins >= 1) {
          liveKitchenWaitMinutes = Math.round(mins);
          updateHeaderControls();
        }
      }
    },
    (err) => {
      console.warn('kitchenSettings listener warning:', err && err.message ? err.message : err);
    }
  );
}

async function updateLiveKitchenWait(nextMinutes) {
  if (!kitchenDb || !isUnlocked) return;
  const clamped = Math.max(2, Math.min(90, Math.round(Number(nextMinutes) || 10)));
  liveKitchenWaitMinutes = clamped;
  updateHeaderControls();
  try {
    await setDoc(doc(kitchenDb, 'kitchenSettings', 'live'), {
      approxWaitMinutes: clamped,
      updatedAt: Date.now(),
      updatedBy: 'Staff'
    });
    showToast(`Live kitchen wait set to ~${clamped} mins (Approx.)`);
  } catch (err) {
    console.error('Failed to update live kitchen wait:', err);
    showToast(err && err.message ? err.message : 'Unable to save live kitchen wait.');
  }
}

// ==========================================
// Menu Item Stock / Pause / Available-From Sync
// ==========================================
function subscribeToMenuAvailability() {
  if (!kitchenDb) return;
  if (unsubscribeMenuAvailability) {
    unsubscribeMenuAvailability();
    unsubscribeMenuAvailability = null;
  }
  unsubscribeMenuAvailability = onSnapshot(
    doc(kitchenDb, 'kitchenSettings', 'menuAvailability'),
    (snap) => {
      const data = snap.exists() ? snap.data() || {} : {};
      menuAvailability = data.items && typeof data.items === 'object' ? data.items : {};
      updateHeaderControls();
      if (isMenuStockModalOpen) renderMenuStockModal();
    },
    (err) => {
      console.warn('menuAvailability listener warning:', err && err.message ? err.message : err);
    }
  );
}

function getKitchenDishAvailability(dishId) {
  const entry = menuAvailability && menuAvailability[dishId];
  if (!entry || typeof entry !== 'object') {
    return { status: 'available', availableFrom: '', label: 'Available', cssClass: 'is-available' };
  }
  const status = String(entry.status || 'available');
  const availableFrom = String(entry.availableFrom || '').trim();
  if (status === 'paused') {
    return { status: 'paused', availableFrom, label: 'Booking Paused', cssClass: 'is-paused' };
  }
  if (status === 'out_of_stock') {
    return { status: 'out_of_stock', availableFrom, label: 'Out of Stock', cssClass: 'is-out-of-stock' };
  }
  if (status === 'available_from') {
    return {
      status: 'available_from',
      availableFrom,
      label: availableFrom ? `Available from ${availableFrom}` : 'Available Later',
      cssClass: 'is-available-from'
    };
  }
  return { status: 'available', availableFrom: '', label: 'Available', cssClass: 'is-available' };
}

function formatTimeInputToClock(rawTime) {
  const txt = String(rawTime || '').trim();
  if (!txt) return '';
  if (/^\d{1,2}:\d{2}$/.test(txt)) {
    const [hStr, mStr] = txt.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isFinite(h) && Number.isFinite(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      const period = h >= 12 ? 'PM' : 'AM';
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}:${String(m).padStart(2, '0')} ${period}`;
    }
  }
  return txt;
}

function getDefaultTimeValueForDish(dishId) {
  if (draftAvailableFromByDish.has(dishId)) return draftAvailableFromByDish.get(dishId);
  const d = new Date(Date.now() + 30 * 60000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

async function updateDishMenuStatus(dishId, { status, availableFrom = '' }) {
  if (!kitchenDb || !isUnlocked || !dishId || menuSavingDishIds.has(dishId)) return;
  menuSavingDishIds.add(dishId);
  if (isMenuStockModalOpen) renderMenuStockModal();

  try {
    const nextItems = { ...(menuAvailability || {}) };
    if (status === 'available') {
      delete nextItems[dishId];
    } else {
      nextItems[dishId] = {
        status,
        availableFrom: status === 'available_from' ? formatTimeInputToClock(availableFrom) : '',
        updatedAt: Date.now()
      };
    }

    await setDoc(doc(kitchenDb, 'kitchenSettings', 'menuAvailability'), {
      items: nextItems,
      updatedAt: Date.now(),
      updatedBy: 'Staff'
    });
    menuAvailability = nextItems;
    const dish = DISHES.find((d) => d.id === dishId);
    const label = getKitchenDishAvailability(dishId).label;
    showToast(`${dish ? dish.name : dishId}: ${label}`);
  } catch (err) {
    console.error('Failed to update menu availability:', err);
    showToast(err && err.message ? err.message : 'Unable to update item availability.');
  } finally {
    menuSavingDishIds.delete(dishId);
    updateHeaderControls();
    if (isMenuStockModalOpen) renderMenuStockModal();
  }
}

async function resetAllDishAvailability() {
  if (!kitchenDb || !isUnlocked || menuSavingDishIds.has('__all__')) return;
  menuSavingDishIds.add('__all__');
  if (isMenuStockModalOpen) renderMenuStockModal();

  try {
    await setDoc(doc(kitchenDb, 'kitchenSettings', 'menuAvailability'), {
      items: {},
      updatedAt: Date.now(),
      updatedBy: 'Staff'
    });
    menuAvailability = {};
    showToast('All menu items set to Available!');
  } catch (err) {
    console.error('Failed to reset menu availability:', err);
    showToast(err && err.message ? err.message : 'Unable to reset menu stock.');
  } finally {
    menuSavingDishIds.delete('__all__');
    updateHeaderControls();
    if (isMenuStockModalOpen) renderMenuStockModal();
  }
}

function renderMenuDishRowsHtml() {
  const q = String(menuStockSearchQuery || '').trim().toLowerCase();
  const filteredDishes = DISHES.filter(
    (d) =>
      !q ||
      d.name.toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q)
  );
  if (!filteredDishes.length) {
    return `<div class="empty-state"><h3>No matching menu items</h3><p>Try another dish name.</p></div>`;
  }
  return filteredDishes
    .map((dish) => {
      const avail = getKitchenDishAvailability(dish.id);
      const isBusy = menuSavingDishIds.has(dish.id) || menuSavingDishIds.has('__all__');
      const timeVal = getDefaultTimeValueForDish(dish.id);
      const isUnavailable = avail.status !== 'available';
      return `
        <div class="kitchen-menu-row ${isUnavailable ? 'is-unavailable' : ''}">
          <div class="kitchen-menu-row-top">
            <div class="kitchen-menu-dish-info">
              <img class="kitchen-menu-thumb" src="${escapeHtml(dish.image)}" alt="${escapeHtml(dish.name)}" />
              <div>
                <div class="kitchen-menu-dish-title">${escapeHtml(dish.name)}</div>
                <div class="kitchen-menu-dish-meta">${escapeHtml(dish.category)} · ${formatMoney(dish.price)}</div>
              </div>
            </div>
            <span class="kitchen-avail-pill ${avail.cssClass}">${escapeHtml(avail.label)}</span>
          </div>
          <div class="kitchen-menu-actions">
            <button
              type="button"
              class="kitchen-shortcut-btn ${avail.status === 'available' ? 'is-espresso' : 'is-subtle'}"
              data-dish-status="available"
              data-dish-id="${escapeHtml(dish.id)}"
              ${isBusy ? 'disabled' : ''}
            >Available</button>
            <button
              type="button"
              class="kitchen-shortcut-btn ${avail.status === 'paused' ? 'is-espresso' : 'is-subtle'}"
              data-dish-status="paused"
              data-dish-id="${escapeHtml(dish.id)}"
              ${isBusy ? 'disabled' : ''}
            >Pause Booking</button>
            <button
              type="button"
              class="kitchen-shortcut-btn ${avail.status === 'out_of_stock' ? 'is-danger' : 'is-subtle'}"
              data-dish-status="out_of_stock"
              data-dish-id="${escapeHtml(dish.id)}"
              ${isBusy ? 'disabled' : ''}
            >Out of Stock</button>
            <div class="kitchen-avail-time-group">
              <input
                type="time"
                id="dish-avail-time-${escapeHtml(dish.id)}"
                class="kitchen-avail-time-input"
                data-dish-avail-time="${escapeHtml(dish.id)}"
                value="${escapeHtml(timeVal)}"
                aria-label="Will be available from time for ${escapeHtml(dish.name)}"
                ${isBusy ? 'disabled' : ''}
              />
              <button
                type="button"
                class="kitchen-shortcut-btn ${avail.status === 'available_from' ? 'is-espresso' : 'is-subtle'}"
                data-dish-status="available_from"
                data-dish-id="${escapeHtml(dish.id)}"
                ${isBusy ? 'disabled' : ''}
              >Available From</button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderMenuStockModal() {
  const backdrop = document.getElementById('kitchen-menu-backdrop');
  const content = document.getElementById('kitchen-menu-content');
  if (!backdrop || !content) return;

  if (!isMenuStockModalOpen) {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    return;
  }

  const unavailableCount = Object.keys(menuAvailability || {}).filter(
    (k) => menuAvailability[k] && menuAvailability[k].status && menuAvailability[k].status !== 'available'
  ).length;

  const existingSearch = document.getElementById('kitchen-menu-search-input');
  const hadFocus = existingSearch && document.activeElement === existingSearch;
  const listEl = document.getElementById('kitchen-menu-list-body');
  const scrollPos = listEl ? listEl.scrollTop : 0;

  content.innerHTML = `
    <div class="kitchen-menu-modal-head">
      <div>
        <p class="eyebrow">LIVE STUDENT MENU AVAILABILITY</p>
        <h2 id="kitchen-menu-title" style="font-size: 20px; margin: 2px 0;">Menu Stock &amp; Pause Controls</h2>
        <p style="font-size: 12.5px; color: var(--ink-secondary); margin: 2px 0 0;">
          Pause booking, mark items Out of Stock, or set "Will be available from" time live on the student menu.
        </p>
      </div>
      <button type="button" id="close-menu-stock-btn" class="icon-btn" aria-label="Close menu stock modal">✕</button>
    </div>
    <div class="kitchen-menu-modal-tools">
      <input
        id="kitchen-menu-search-input"
        class="text-input"
        type="search"
        placeholder="Filter menu item..."
        value="${escapeHtml(menuStockSearchQuery)}"
        style="flex: 1 1 200px;"
      />
      ${unavailableCount > 0
        ? `<button type="button" id="reset-all-menu-stock-btn" class="btn btn-secondary btn-sm" ${menuSavingDishIds.has('__all__') ? 'disabled' : ''}>Resume All (${unavailableCount})</button>`
        : `<span class="kitchen-avail-pill is-available">All ${DISHES.length} Items Available</span>`
      }
    </div>
    <div id="kitchen-menu-list-body" class="kitchen-menu-list">
      ${renderMenuDishRowsHtml()}
    </div>
  `;

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');

  const newListEl = document.getElementById('kitchen-menu-list-body');
  if (newListEl && scrollPos > 0) newListEl.scrollTop = scrollPos;
  if (hadFocus) {
    const newSearch = document.getElementById('kitchen-menu-search-input');
    if (newSearch) {
      newSearch.focus({ preventScroll: true });
      const len = newSearch.value.length;
      if (typeof newSearch.setSelectionRange === 'function') {
        try {
          newSearch.setSelectionRange(len, len);
        } catch { }
      }
    }
  }
}

// ==========================================
// User Complaints & Bug Reports Sync & Modals
// ==========================================
function subscribeToComplaints() {
  if (!kitchenDb) return;
  if (unsubscribeComplaints) {
    unsubscribeComplaints();
    unsubscribeComplaints = null;
  }
  const q = query(collection(kitchenDb, 'complaints'), orderBy('createdAt', 'desc'));
  unsubscribeComplaints = onSnapshot(
    q,
    (snap) => {
      complaintsList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      updateHeaderControls();
      if (isComplaintsModalOpen) renderComplaintsModal();
    },
    (err) => {
      console.warn('Complaints listener warning:', err && err.message ? err.message : err);
    }
  );
}

function subscribeToBugReports() {
  if (!kitchenDb) return;
  if (unsubscribeBugReports) {
    unsubscribeBugReports();
    unsubscribeBugReports = null;
  }
  const q = query(collection(kitchenDb, 'bug_reports'), orderBy('createdAt', 'desc'));
  unsubscribeBugReports = onSnapshot(
    q,
    (snap) => {
      bugReportsList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      updateHeaderControls();
      if (isBugsModalOpen) renderBugReportsModal();
    },
    (err) => {
      console.warn('Bug reports listener warning:', err && err.message ? err.message : err);
    }
  );
}

async function updateSupportTicketStatus(collectionName, ticketId, nextStatus) {
  if (!kitchenDb || !isUnlocked || !ticketId || ticketUpdatingIds.has(ticketId)) return;
  ticketUpdatingIds.add(ticketId);
  if (collectionName === 'complaints' && isComplaintsModalOpen) renderComplaintsModal();
  if (collectionName === 'bug_reports' && isBugsModalOpen) renderBugReportsModal();

  try {
    await updateDoc(doc(kitchenDb, collectionName, ticketId), {
      status: nextStatus,
      resolvedAt: nextStatus === 'Resolved' ? Date.now() : null
    });
    showToast(`${ticketId} marked ${nextStatus}`);
  } catch (err) {
    console.error(`Failed to update ${collectionName} ticket:`, err);
    showToast(err && err.message ? err.message : 'Unable to update ticket status.');
  } finally {
    ticketUpdatingIds.delete(ticketId);
    updateHeaderControls();
    if (collectionName === 'complaints' && isComplaintsModalOpen) renderComplaintsModal();
    if (collectionName === 'bug_reports' && isBugsModalOpen) renderBugReportsModal();
  }
}

function renderTicketsModal({
  backdropId,
  contentId,
  titleId,
  eyebrow,
  heading,
  subtitle,
  closeBtnId,
  isOpen,
  items,
  filterVal,
  filterAttr,
  collectionName,
  isBug = false
}) {
  const backdrop = document.getElementById(backdropId);
  const content = document.getElementById(contentId);
  if (!backdrop || !content) return;

  if (!isOpen) {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    return;
  }

  const openCount = items.filter((t) => (t.status || 'Open') !== 'Resolved').length;
  const resolvedCount = items.filter((t) => t.status === 'Resolved').length;
  const visible = items.filter((t) => {
    const status = t.status || 'Open';
    if (filterVal === 'Open') return status !== 'Resolved';
    if (filterVal === 'Resolved') return status === 'Resolved';
    return true;
  });

  content.innerHTML = `
    <div class="kitchen-menu-modal-head">
      <div>
        <p class="eyebrow">${eyebrow}</p>
        <h2 id="${titleId}" style="font-size: 20px; margin: 2px 0;">${heading}</h2>
        <p style="font-size: 12.5px; color: var(--ink-secondary); margin: 2px 0 0;">${subtitle}</p>
      </div>
      <button type="button" id="${closeBtnId}" class="icon-btn" aria-label="Close modal">✕</button>
    </div>
    <div class="kitchen-menu-modal-tools">
      ${[
        { key: 'Open', label: `Open (${openCount})` },
        { key: 'Resolved', label: `Resolved (${resolvedCount})` },
        { key: 'All', label: `All (${items.length})` }
      ]
        .map(
          (f) => `
          <button
            type="button"
            class="kitchen-shortcut-btn ${filterVal === f.key ? 'is-espresso' : 'is-subtle'}"
            ${filterAttr}="${f.key}"
          >${f.label}</button>
        `
        )
        .join('')}
    </div>
    <div class="kitchen-menu-list">
      ${visible.length === 0
        ? `<div class="empty-state"><h3>No ${escapeHtml(filterVal.toLowerCase())} ${isBug ? 'bug reports' : 'complaints'}</h3><p>Submissions from the student portal appear here live.</p></div>`
        : visible
            .map((t) => {
              const status = t.status || 'Open';
              const isResolved = status === 'Resolved';
              const isBusy = ticketUpdatingIds.has(t.id);
              const createdStr = formatClock(getOrderCreatedMs(t));
              const dateStr = t.createdAt
                ? new Date(Number(t.createdAt) || Date.now()).toLocaleDateString([], { month: 'short', day: 'numeric' })
                : '';
              const nextStatus = isResolved ? 'Open' : 'Resolved';
              return `
                <article class="kitchen-ticket-card ${isResolved ? 'is-resolved' : ''}">
                  <div class="kitchen-ticket-head">
                    <div>
                      <strong style="font-size: 15px; color: #1B120E;">${escapeHtml(t.name || 'Campus User')}</strong>
                      <span style="font-size: 12.5px; color: var(--ink-secondary);"> · ${escapeHtml(t.email || 'No email')}</span>
                      <div style="font-size: 11.5px; color: var(--ink-muted); margin-top: 2px;">
                        Ticket <code>${escapeHtml(t.id)}</code> · ${isBug ? escapeHtml(t.category || 'Bug') : escapeHtml(t.topic || 'Support')}
                        ${isBug && (t.page || t.device) ? ` · ${escapeHtml(t.page || '')}${t.device ? ` (${escapeHtml(t.device)})` : ''}` : ''}
                      </div>
                    </div>
                    <span class="status-pill ${isResolved ? 'approved' : 'preparing'}">${escapeHtml(status)}</span>
                  </div>
                  <div class="kitchen-ticket-msg">${escapeHtml(isBug ? t.description : t.message)}</div>
                  <div class="kitchen-ticket-meta">
                    <span>Submitted ${escapeHtml(dateStr)} ${escapeHtml(createdStr)}</span>
                    <button
                      type="button"
                      class="kitchen-shortcut-btn ${isResolved ? 'is-subtle' : 'is-espresso'}"
                      data-ticket-collection="${collectionName}"
                      data-ticket-id="${escapeHtml(t.id)}"
                      data-ticket-next="${nextStatus}"
                      ${isBusy ? 'disabled' : ''}
                    >${isBusy ? 'Saving...' : isResolved ? 'Reopen' : 'Mark Resolved'}</button>
                  </div>
                </article>
              `;
            })
            .join('')}
    </div>
  `;

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
}

function renderComplaintsModal() {
  renderTicketsModal({
    backdropId: 'kitchen-complaints-backdrop',
    contentId: 'kitchen-complaints-content',
    titleId: 'kitchen-complaints-title',
    eyebrow: 'STUDENT SUPPORT DESK',
    heading: 'User Complaints & Inquiries',
    subtitle: 'Submitted from Contact Canteen Support in the Student Portal.',
    closeBtnId: 'close-complaints-modal-btn',
    isOpen: isComplaintsModalOpen,
    items: complaintsList,
    filterVal: complaintsFilter,
    filterAttr: 'data-complaints-filter',
    collectionName: 'complaints',
    isBug: false
  });
}

function renderBugReportsModal() {
  renderTicketsModal({
    backdropId: 'kitchen-bugs-backdrop',
    contentId: 'kitchen-bugs-content',
    titleId: 'kitchen-bugs-title',
    eyebrow: 'TECHNICAL DIAGNOSTICS',
    heading: 'Student Portal Bug Reports',
    subtitle: 'Submitted directly from the Report Bug option in the Student Portal.',
    closeBtnId: 'close-bugs-modal-btn',
    isOpen: isBugsModalOpen,
    items: bugReportsList,
    filterVal: bugsFilter,
    filterAttr: 'data-bugs-filter',
    collectionName: 'bug_reports',
    isBug: true
  });
}

// ==========================================
// Orders Stream & Student Lookup
// ==========================================
async function resolveMissingStudentNames(orderList) {
  if (!kitchenDb || !isUnlocked) return;
  const uidsToFetch = [];
  for (const order of orderList) {
    const uid = (order && (order.uid || order.userId)) || '';
    if (uid && !order.studentName && !order.customerName) {
      if (!studentProfileCache.has(uid)) {
        studentProfileCache.set(uid, null);
        uidsToFetch.push(uid);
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
      } catch { }
    })
  );

  if (didUpdate && isUnlocked) {
    render();
    renderNewOrderAlertModal();
  }
}

function enqueueAlertForOrder(orderId) {
  if (!orderId) return;
  if (activeAlertOrderId === orderId || alertQueue.includes(orderId)) return;
  if (!activeAlertOrderId) {
    const ord = orders.find((o) => o.id === orderId);
    activeAlertOrderId = orderId;
    alertModalPrepMinutes = getOrderPrepMinutes(ord);
    startRepeatingLoudAlert();
    renderNewOrderAlertModal();
  } else {
    alertQueue.push(orderId);
  }
}

function advanceAlertQueue() {
  stopRepeatingLoudAlert();
  activeAlertOrderId = null;
  while (alertQueue.length > 0) {
    const nextId = alertQueue.shift();
    const ord = orders.find((o) => o.id === nextId);
    if (ord && normalizeKitchenStage(ord) === 'incoming') {
      activeAlertOrderId = nextId;
      alertModalPrepMinutes = getOrderPrepMinutes(ord);
      startRepeatingLoudAlert();
      break;
    }
  }
  renderNewOrderAlertModal();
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
        if (hasInitialSnapshot && !knownOrderIds.has(ord.id) && normalizeKitchenStage(ord) === 'incoming') {
          newlyArrived.push(ord);
        }
        knownOrderIds.add(ord.id);
      }
      hasInitialSnapshot = true;

      orders = nextOrders;

      if (activeAlertOrderId) {
        const currentAlertOrd = orders.find((o) => o.id === activeAlertOrderId);
        if (!currentAlertOrd || normalizeKitchenStage(currentAlertOrd) !== 'incoming') {
          advanceAlertQueue();
        }
      }

      if (newlyArrived.length > 0) {
        newlyArrived.forEach((o) => enqueueAlertForOrder(o.id));
      }

      render();
      if (activeAlertOrderId) renderNewOrderAlertModal();
      resolveMissingStudentNames(nextOrders);
    },
    (err) => {
      console.error('Kitchen Firestore orders listener error:', err);
      showToast(err && err.message ? err.message : 'Unable to stream live orders.');
    }
  );
}

// ==========================================
// Refunds & Order Mutations
// ==========================================
async function acceptOrderWithPrepTime(orderId, prepMinutes) {
  if (!kitchenDb || !orderId || updatingOrderIds.has(orderId)) return;
  const mins = Math.max(1, Math.min(180, Math.round(Number(prepMinutes) || 10)));
  const now = Date.now();
  const estReadyAt = now + mins * 60000;

  updatingOrderIds.add(orderId);
  isAlertActionSubmitting = true;
  if (activeAlertOrderId === orderId) {
    stopRepeatingLoudAlert();
  }
  render();
  renderNewOrderAlertModal();

  try {
    await updateDoc(doc(kitchenDb, 'orders', orderId), {
      status: 'Being Prepared',
      approxPrepMinutes: mins,
      waitMinutes: mins,
      estimatedReadyAt: estReadyAt,
      arrivalTimeMs: estReadyAt,
      prepTimeUpdatedAt: now
    });
    draftPrepMinutesByOrder.set(orderId, mins);
    showToast(`Order #${orderId} accepted (~${mins} mins approx.)`);
    if (activeAlertOrderId === orderId) {
      advanceAlertQueue();
    }
  } catch (err) {
    console.error('Failed to accept order:', err);
    showToast(err && err.message ? err.message : 'Could not accept order.');
  } finally {
    updatingOrderIds.delete(orderId);
    isAlertActionSubmitting = false;
    render();
    renderNewOrderAlertModal();
  }
}

async function updateOrderApproxPrepTime(orderId, prepMinutes) {
  if (!kitchenDb || !orderId || updatingOrderIds.has(orderId)) return;
  const mins = Math.max(1, Math.min(180, Math.round(Number(prepMinutes) || 10)));
  const now = Date.now();
  const estReadyAt = now + mins * 60000;

  updatingOrderIds.add(orderId);
  render();

  try {
    await updateDoc(doc(kitchenDb, 'orders', orderId), {
      approxPrepMinutes: mins,
      waitMinutes: mins,
      estimatedReadyAt: estReadyAt,
      arrivalTimeMs: estReadyAt,
      prepTimeUpdatedAt: now
    });
    draftPrepMinutesByOrder.set(orderId, mins);
    showToast(`Updated Order #${orderId} approx. prep time to ~${mins} mins`);
  } catch (err) {
    console.error('Failed to update prep time:', err);
    showToast(err && err.message ? err.message : 'Unable to update prep time.');
  } finally {
    updatingOrderIds.delete(orderId);
    render();
  }
}

async function transitionOrderStage(orderId, nextStatus) {
  if (!kitchenDb || !orderId || updatingOrderIds.has(orderId)) return;
  updatingOrderIds.add(orderId);
  render();

  try {
    const now = Date.now();
    const patch = { status: nextStatus };
    if (nextStatus === 'Order Ready') {
      patch.readyAt = now;
    } else if (nextStatus === 'Picked Up') {
      patch.approvedAt = now;
    }
    await updateDoc(doc(kitchenDb, 'orders', orderId), patch);
    showToast(
      nextStatus === 'Order Ready'
        ? `Order #${orderId} marked Order Ready!`
        : `Order #${orderId} handed over & Picked Up!`
    );
  } catch (err) {
    console.error('Order transition failed:', err);
    showToast(err && err.message ? err.message : 'Unable to update order status.');
  } finally {
    updatingOrderIds.delete(orderId);
    render();
  }
}

async function processOrderRefund({ orderId, targetStatus, reason }) {
  if (!kitchenDb || !orderId) throw new Error('Order ID is required.');
  const cleanReason = String(reason || 'Cancelled by canteen kitchen').trim().slice(0, 200);
  const orderRef = doc(kitchenDb, 'orders', orderId);
  const freshSnap = await getDoc(orderRef);

  if (!freshSnap.exists()) {
    throw new Error(`Order #${orderId} was not found.`);
  }
  const freshOrder = { id: freshSnap.id, ...freshSnap.data() };
  if (freshOrder.refundStatus === 'refunded') {
    throw new Error(`Order #${orderId} has already been refunded (${freshOrder.refundId || 'Refunded'}).`);
  }

  const totalAmount = getOrderTotal(freshOrder);
  const targetUid = String(freshOrder.userId || freshOrder.uid || '').trim();
  const nowMs = Date.now();

  if (isRazorpayOrder(freshOrder)) {
    const rzpPaymentId = String(freshOrder.razorpayPaymentId || freshOrder.transactionId || '').trim();
    if (!rzpPaymentId || !rzpPaymentId.startsWith('pay_')) {
      throw new Error('Missing valid Razorpay Payment ID (pay_...) for refund.');
    }

    const res = await fetch(`${VERCEL_API_BASE}/api/refund-razorpay-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        razorpay_payment_id: rzpPaymentId,
        amount: Math.round(totalAmount * 100),
        reason: cleanReason,
        orderId
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.refundId) {
      throw new Error(data.error || 'Razorpay refund API call failed.');
    }

    await updateDoc(orderRef, {
      status: targetStatus,
      approvedAt: null,
      refundId: data.refundId,
      refundStatus: 'refunded',
      cancelReason: cleanReason,
      refundedAt: nowMs,
      refundAmount: totalAmount
    });
    return { refundId: data.refundId, amount: totalAmount, method: 'Razorpay' };
  }

  // Wallet order refund inside atomic Firestore transaction
  if (!targetUid) {
    throw new Error('Missing student UID for Campus Wallet refund.');
  }

  const walletRefId = `WLT-REF-${orderId}-${nowMs.toString(36).toUpperCase()}`;
  const userRef = doc(kitchenDb, 'users', targetUid);
  const txnRef = doc(kitchenDb, 'wallet_transactions', walletRefId);

  await runTransaction(kitchenDb, async (tx) => {
    const [txOrderSnap, txUserSnap] = await Promise.all([tx.get(orderRef), tx.get(userRef)]);
    if (!txOrderSnap.exists()) {
      throw new Error(`Order #${orderId} no longer exists.`);
    }
    const txOrderData = txOrderSnap.data() || {};
    if (txOrderData.refundStatus === 'refunded') {
      throw new Error(`Order #${orderId} was already refunded.`);
    }

    if (txUserSnap.exists()) {
      const userData = txUserSnap.data() || {};
      const currentBal =
        typeof userData.walletBalance === 'number'
          ? userData.walletBalance
          : typeof userData.balance === 'number'
            ? userData.balance
            : 0;
      const existingHistory = Array.isArray(userData.walletHistory) ? userData.walletHistory : [];
      const refundEntry = {
        id: walletRefId,
        uid: targetUid,
        referenceId: walletRefId,
        orderId,
        type: 'REFUND',
        amount: totalAmount,
        paymentMethod: 'Campus Wallet Refund',
        status: 'REFUNDED',
        description: `Refund — Token #${orderId}`,
        reason: cleanReason,
        timestampMs: nowMs
      };
      tx.update(userRef, {
        balance: increment(totalAmount),
        walletBalance: currentBal + totalAmount,
        walletHistory: [refundEntry, ...existingHistory].slice(0, 100),
        updatedAt: serverTimestamp()
      });
    }

    tx.set(txnRef, {
      id: walletRefId,
      uid: targetUid,
      referenceId: walletRefId,
      orderId,
      type: 'REFUND',
      amount: totalAmount,
      paymentMethod: 'Campus Wallet Refund',
      status: 'REFUNDED',
      description: `Refund — Token #${orderId}`,
      timestampMs: nowMs,
      createdAt: serverTimestamp()
    });

    tx.update(orderRef, {
      status: targetStatus,
      approvedAt: null,
      refundId: walletRefId,
      refundStatus: 'refunded',
      cancelReason: cleanReason,
      refundedAt: nowMs,
      refundAmount: totalAmount
    });
  });

  return { refundId: walletRefId, amount: totalAmount, method: 'Campus Wallet' };
}

// ==========================================
// QR Pickup Verification & Scanner
// ==========================================
function parseScannedQrText(rawText) {
  const txt = String(rawText || '').trim();
  if (!txt) return '';
  if (txt.startsWith('{')) {
    try {
      const parsed = JSON.parse(txt);
      return String(parsed.orderId || parsed.tokenId || '').trim();
    } catch {
      return '';
    }
  }
  if (txt.startsWith('VISHNU:')) {
    const parts = txt.split(':');
    return String(parts[1] || '').trim();
  }
  return txt.replace(/^#/, '');
}

async function stopQrCamera() {
  if (qrScannerInstance) {
    try {
      if (qrScannerInstance.isScanning) {
        await qrScannerInstance.stop();
      }
      await qrScannerInstance.clear();
    } catch {
      // Ignore cleanup warnings
    }
    qrScannerInstance = null;
  }
}

async function processQrPickupLookup(orderId) {
  if (!orderId) {
    return {
      type: 'error',
      title: '✕ Invalid / Unrecognized QR',
      message: 'This QR code does not contain a valid Canoe & Cuisine Order Token.'
    };
  }

  const orderRef = doc(kitchenDb, 'orders', orderId);
  const snap = await getDoc(orderRef);

  if (!snap.exists()) {
    return {
      type: 'error',
      title: `✕ Invalid Token #${orderId}`,
      message: `Order #${orderId} was not found in Firestore.`
    };
  }

  const order = { id: snap.id, ...snap.data() };
  const stage = normalizeKitchenStage(order);

  if (stage === 'ready') {
    const nowMs = Date.now();
    await updateDoc(orderRef, {
      status: 'Picked Up',
      approvedAt: nowMs
    });
    const { studentName, rollNumber } = getStudentDisplay(order);
    return {
      type: 'success',
      title: `✓ Picked Up #${order.id}`,
      message: `${studentName} (${rollNumber}) · ${formatMoney(getOrderTotal(order))} verified at ${formatClock(nowMs)}.`
    };
  }

  if (stage === 'pickedup') {
    const pickedTime = order.approvedAt ? formatClock(order.approvedAt) : 'earlier';
    return {
      type: 'error',
      title: `✕ Already Claimed · #${order.id}`,
      message: `Handover blocked! Collected at ${pickedTime}. Screenshots cannot be claimed twice.`
    };
  }

  if (stage === 'cancelled') {
    return {
      type: 'error',
      title: `✕ Order ${order.status} · #${order.id}`,
      message: `Handover blocked! Cancelled & refunded (${order.cancelReason || 'Refunded'}).`
    };
  }

  return {
    type: 'error',
    title: `✕ Not Ready Yet · #${order.id}`,
    message: `Current status is "${order.status}". Mark it "Order Ready" before pickup handover.`
  };
}

async function verifyAndCompleteQrPickup(rawDecodedText) {
  if (!kitchenDb || isProcessingScan) return;
  const orderId = parseScannedQrText(rawDecodedText);
  if (!orderId) {
    playQrBlockedBuzz();
    qrScanFeedback = {
      type: 'error',
      title: '✕ Invalid / Unrecognized QR',
      message: 'This QR code does not contain a valid Canoe & Cuisine Order Token.'
    };
    renderQrScannerModal();
    return;
  }

  isProcessingScan = true;
  renderQrScannerModal();

  try {
    const result = await processQrPickupLookup(orderId);
    qrScanFeedback = result;
    if (result.type === 'success') {
      await stopQrCamera();
      playQrSuccessChime();
      showToast(`QR Verified: Order #${orderId} handed over!`);
    } else {
      playQrBlockedBuzz();
    }
  } catch (err) {
    playQrBlockedBuzz();
    qrScanFeedback = {
      type: 'error',
      title: '✕ Verification Failed',
      message: err && err.message ? err.message : 'Unable to verify order in Firestore.'
    };
  } finally {
    isProcessingScan = false;
    renderQrScannerModal();
  }
}

async function startQrCameraScanner() {
  try {
    const readerEl = document.getElementById('kitchen-qr-reader');
    if (!readerEl) return;
    if (typeof window.Html5Qrcode !== 'function') {
      qrScanFeedback = {
        type: 'error',
        title: '✕ Scanner Unavailable',
        message: 'Camera scanner library failed to load. Type the Token ID below to verify.'
      };
      renderQrScannerModal();
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      qrScanFeedback = {
        type: 'error',
        title: '✕ Camera Unsupported',
        message: 'Camera access is unavailable on this browser/connection. Use Token ID verification below.'
      };
      renderQrScannerModal();
      return;
    }
    await stopQrCamera();
    qrScannerInstance = new window.Html5Qrcode('kitchen-qr-reader');
    await qrScannerInstance.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 210, height: 210 } },
      (decodedText) => {
        if (!isProcessingScan && isQrScannerOpen) {
          verifyAndCompleteQrPickup(decodedText);
        }
      },
      () => { }
    );
  } catch (err) {
    qrScannerInstance = null;
    qrScanFeedback = {
      type: 'error',
      title: '✕ Camera Permission / Hardware Issue',
      message:
        (err && err.message ? err.message : 'Unable to access rear camera.') +
        ' You can type the Token ID below.'
    };
    renderQrScannerModal();
  }
}

async function stopDockedQrCamera() {
  if (dockedQrInstance) {
    try {
      if (dockedQrInstance.isScanning) {
        await dockedQrInstance.stop();
      }
      await dockedQrInstance.clear();
    } catch {
      // Ignore cleanup warnings
    }
    dockedQrInstance = null;
  }
}

function getDockedBannerHtml() {
  if (!dockedScanFeedback) {
    return `
      <div class="kitchen-docked-banner is-idle">
        <span class="kitchen-docked-badge-icon" style="background: #392E2A;">QR</span>
        <div>
          <strong>Ready for Continuous Student Pickup Scanning</strong>
          <div style="font-size: 12.5px;">Hold any student Order Ready QR in front of the counter camera. Feed stays live with a 3-second per-token cooldown.</div>
        </div>
      </div>
    `;
  }
  const isOk = dockedScanFeedback.type === 'success';
  return `
    <div class="kitchen-docked-banner ${isOk ? 'is-success' : 'is-error'}" role="status" aria-live="polite">
      <span class="kitchen-docked-badge-icon">${isOk ? '✓' : '✕'}</span>
      <div>
        <strong style="font-size: 15px;">${escapeHtml(dockedScanFeedback.title)}</strong>
        <div style="font-size: 13px;">${escapeHtml(dockedScanFeedback.message)}</div>
      </div>
    </div>
  `;
}

function updateDockedScanBanner() {
  const bannerSlot = document.getElementById('kitchen-docked-scan-banner');
  if (bannerSlot) {
    bannerSlot.innerHTML = getDockedBannerHtml();
  }
}

async function handleDockedQrDecode(rawDecodedText) {
  if (!kitchenDb || !alwaysOnCameraEnabled || !isUnlocked) return;
  const orderId = parseScannedQrText(rawDecodedText);
  const cooldownKey = orderId || String(rawDecodedText || '').trim();
  if (!cooldownKey) return;

  const now = Date.now();
  const prevScanAt = lastScanTimestampByToken.get(cooldownKey) || 0;
  if (now - prevScanAt < SCAN_COOLDOWN_MS) {
    return;
  }
  if (dockedIsProcessing) return;

  lastScanTimestampByToken.set(cooldownKey, now);
  dockedIsProcessing = true;

  try {
    const result = await processQrPickupLookup(orderId);
    dockedScanFeedback = result;
    updateDockedScanBanner();
    if (result.type === 'success') {
      playQrSuccessChime();
      showToast(result.title);
    } else {
      playQrBlockedBuzz();
    }
  } catch (err) {
    playQrBlockedBuzz();
    dockedScanFeedback = {
      type: 'error',
      title: '✕ Scan Error',
      message: err && err.message ? err.message : 'Unable to verify order in Firestore.'
    };
    updateDockedScanBanner();
  } finally {
    dockedIsProcessing = false;
  }
}

async function startDockedQrCamera() {
  try {
    const readerEl = document.getElementById('kitchen-docked-qr-reader');
    if (!readerEl || dockedQrInstance) return;
    if (
      typeof window.Html5Qrcode !== 'function' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      dockedQrInstance = null;
      dockedScanFeedback = {
        type: 'error',
        title: '✕ Camera Unavailable',
        message: 'Rear camera unavailable on this browser. Enter a Token ID below to verify pickup.'
      };
      updateDockedScanBanner();
      return;
    }

    dockedQrInstance = new window.Html5Qrcode('kitchen-docked-qr-reader');
    await dockedQrInstance.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 210, height: 210 } },
      (decodedText) => {
        handleDockedQrDecode(decodedText);
      },
      () => { }
    );
  } catch (err) {
    dockedQrInstance = null;
    dockedScanFeedback = {
      type: 'error',
      title: '✕ Camera Unavailable',
      message:
        (err && err.message ? err.message : 'Allow camera access to scan student QR codes.') +
        ' Or type a Token ID below.'
    };
    updateDockedScanBanner();
  }
}

function syncDockedScannerMount() {
  const wrap = document.getElementById('kitchen-docked-scanner-wrap');
  if (!wrap) return;

  const shouldShow = isUnlocked && alwaysOnCameraEnabled;
  wrap.classList.toggle('hidden', !shouldShow);

  if (!shouldShow) {
    if (dockedQrInstance) {
      stopDockedQrCamera();
    }
    if (wrap.innerHTML) {
      wrap.innerHTML = '';
    }
    return;
  }

  // Only mount inner DOM once so active video stream is never destroyed on dashboard re-renders
  if (!document.getElementById('kitchen-docked-qr-reader')) {
    wrap.innerHTML = `
      <div class="kitchen-docked-card">
        <div class="kitchen-docked-head">
          <div>
            <p class="eyebrow" style="margin: 0;">CONTINUOUS COUNTER SCANNER</p>
            <h2 style="font-size: 19px; margin: 2px 0 0;">Always-On QR Pickup Camera</h2>
          </div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span class="kitchen-live-pill"><span class="status-dot"></span>Camera Running · 3s Cooldown</span>
            <button type="button" id="kitchen-docked-close-btn" class="btn btn-secondary btn-sm">Turn Off Camera</button>
          </div>
        </div>
        <div class="kitchen-docked-grid">
          <div id="kitchen-docked-qr-reader" class="kitchen-docked-reader"></div>
          <div class="kitchen-docked-status-panel">
            <div id="kitchen-docked-scan-banner">${getDockedBannerHtml()}</div>
            <form id="kitchen-docked-manual-form" style="display: flex; gap: 8px;">
              <input
                id="kitchen-docked-token-input"
                class="text-input"
                type="text"
                placeholder="Fallback: Type Token ID (e.g. CR-624)"
              />
              <button type="submit" class="btn kitchen-espresso-btn btn-sm">Verify</button>
            </form>
          </div>
        </div>
      </div>
    `;
  } else {
    updateDockedScanBanner();
  }

  if (!isQrScannerOpen && !dockedQrInstance) {
    startDockedQrCamera().catch(() => {});
  }
}

async function openQrScannerModal() {
  try {
    if (dockedQrInstance) {
      await stopDockedQrCamera();
    }
    isQrScannerOpen = true;
    qrScanFeedback = null;
    renderQrScannerModal();
    await startQrCameraScanner();
  } catch {
    qrScanFeedback = {
      type: 'error',
      title: '✕ Scanner Error',
      message: 'Could not start rear camera. Enter Token ID manually below.'
    };
    renderQrScannerModal();
  }
}

async function closeQrScannerModal() {
  try {
    isQrScannerOpen = false;
    qrScanFeedback = null;
    await stopQrCamera();
    const backdrop = document.getElementById('kitchen-qr-backdrop');
    if (backdrop) {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
    if (isUnlocked && alwaysOnCameraEnabled) {
      syncDockedScannerMount();
      startDockedQrCamera().catch(() => {});
    }
  } catch { }
}

// ==========================================
// UI Helpers & Renderers
// ==========================================
function getStudentDisplay(order) {
  const uid = (order && (order.uid || order.userId)) || '';
  const cached = uid ? studentProfileCache.get(uid) : null;
  const studentName =
    order.studentName || order.customerName || (cached && cached.name) || 'Campus Student';
  const rollNumber = order.campusId || (cached && cached.campusId) || 'CAMPUS';
  return { studentName, rollNumber };
}

function renderPaymentBadge(order) {
  const txId = String(order.razorpayPaymentId || order.transactionId || '').trim();
  const label = isRazorpayOrder(order)
    ? order.paymentDetails || 'Razorpay'
    : order.paymentDetails || 'Campus Wallet';

  if (isRazorpayOrder(order)) {
    return `
      <div class="kitchen-pay-row">
        <span class="kitchen-pay-badge is-razorpay">${escapeHtml(label)}</span>
        <span class="kitchen-pay-id">Payment ID: <code>${escapeHtml(txId || 'N/A')}</code></span>
      </div>
    `;
  }

  return `
    <div class="kitchen-pay-row">
      <span class="kitchen-pay-badge is-wallet">${escapeHtml(label)}</span>
      ${txId ? `<span class="kitchen-pay-id">Ref: <code>${escapeHtml(txId)}</code></span>` : ''}
    </div>
  `;
}

function renderNewOrderAlertModal() {
  const backdrop = document.getElementById('kitchen-new-order-backdrop');
  const content = document.getElementById('kitchen-new-order-content');
  if (!backdrop || !content) return;

  if (!activeAlertOrderId) {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    return;
  }

  const order = orders.find((o) => o.id === activeAlertOrderId);
  if (!order) {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    return;
  }

  const { studentName, rollNumber } = getStudentDisplay(order);
  const items = Array.isArray(order.items) ? order.items : [];
  const total = getOrderTotal(order);
  const estReadyAt = Date.now() + alertModalPrepMinutes * 60000;

  content.innerHTML = `
    <div class="kitchen-alert-header">
      <div>
        <span class="kitchen-ringing-pill">🔔 New Order Received!</span>
        <div class="kitchen-card-identity" style="margin-top: 10px;">
          <span id="kitchen-new-order-title" class="kitchen-token-badge">#${escapeHtml(order.id)}</span>
          <div class="kitchen-student-meta">
            <div class="kitchen-student-name" style="color: #ffffff;">${escapeHtml(studentName)}</div>
            <div class="kitchen-student-roll" style="color: #fed7aa;">Roll No: <strong>${escapeHtml(rollNumber)}</strong></div>
          </div>
        </div>
      </div>
      <div style="text-align: right;">
        <div class="kitchen-alert-amount">${formatMoney(total)}</div>
        <div style="font-size: 11.5px; color: #fed7aa;">${escapeHtml(order.slotLabel || 'ASAP')}</div>
      </div>
    </div>

    <div class="kitchen-alert-body">
      <ul class="order-items-list kitchen-items-list">
        ${items
          .map(
            (item) => `
            <li>
              <span class="kitchen-item-name"><strong>${Number(item.qty) || 1}×</strong> ${escapeHtml(item.name)}</span>
              <span class="kitchen-item-line-total">${formatMoney((Number(item.price) || 0) * (Number(item.qty) || 1))}</span>
            </li>
          `
          )
          .join('')}
      </ul>

      ${renderPaymentBadge(order)}

      <div class="kitchen-prep-picker">
        <div class="kitchen-prep-picker-head">
          <strong>Set Prep Time</strong>
          <span class="kitchen-approx-note">Approximate time only · Est. ${formatClock(estReadyAt)}</span>
        </div>
        <div class="kitchen-prep-presets">
          ${[5, 10, 15, 20, 30]
            .map(
              (m) => `
              <button
                type="button"
                class="kitchen-prep-chip ${alertModalPrepMinutes === m ? 'active' : ''}"
                data-alert-prep="${m}"
              >
                ${m}m
              </button>
            `
            )
            .join('')}
          <div class="kitchen-prep-stepper">
            <button type="button" class="kitchen-mini-step" data-alert-prep-step="-5">−</button>
            <input
              id="new-order-prep-input"
              class="text-input kitchen-prep-num"
              type="number"
              min="1"
              max="120"
              value="${alertModalPrepMinutes}"
            />
            <button type="button" class="kitchen-mini-step" data-alert-prep-step="5">+</button>
          </div>
        </div>
      </div>

      <div class="kitchen-alert-actions">
        <button
          type="button"
          id="new-order-reject-btn"
          class="btn kitchen-danger-btn"
          ${isAlertActionSubmitting ? 'disabled' : ''}
        >
          Reject &amp; Refund
        </button>
        <button
          type="button"
          id="new-order-accept-btn"
          class="btn kitchen-espresso-btn btn-lg"
          style="flex: 1;"
          ${isAlertActionSubmitting ? 'disabled' : ''}
        >
          ${isAlertActionSubmitting ? 'Accepting...' : `Accept Order (~${alertModalPrepMinutes}m)`}
        </button>
      </div>
    </div>
  `;

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
}

function renderRefundModal() {
  const backdrop = document.getElementById('kitchen-refund-backdrop');
  const content = document.getElementById('kitchen-refund-content');
  if (!backdrop || !content) return;

  if (!refundModalState) {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    return;
  }

  const order = orders.find((o) => o.id === refundModalState.orderId);
  const { studentName, rollNumber } = order ? getStudentDisplay(order) : { studentName: 'Student', rollNumber: '' };
  const total = order ? getOrderTotal(order) : 0;
  const presets = ['Item out of stock', 'Kitchen closed', 'Ingredients unavailable', 'Unable to fulfill in time'];
  const isRejected = refundModalState.targetStatus === 'Rejected';

  content.innerHTML = `
    <div style="padding: 22px 24px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 12px;">
        <div>
          <p class="eyebrow">${isRejected ? 'REJECT ORDER & AUTO-REFUND' : 'CANCEL ORDER & AUTO-REFUND'}</p>
          <h2 id="kitchen-refund-title" style="font-size: 20px; margin: 2px 0;">
            Token #${escapeHtml(refundModalState.orderId)} · ${formatMoney(total)}
          </h2>
          <p style="font-size: 12.5px; color: var(--ink-secondary); margin: 2px 0 0;">
            ${escapeHtml(studentName)} (${escapeHtml(rollNumber)}) · Refund via <strong>${order && isRazorpayOrder(order) ? 'Razorpay Refunds API' : 'Campus Wallet Credit'}</strong>
          </p>
        </div>
        <button type="button" id="close-refund-modal-btn" class="icon-btn" ${refundModalState.submitting ? 'disabled' : ''}>✕</button>
      </div>

      ${refundModalState.error ? `<div class="auth-alert error" role="alert"><span>${escapeHtml(refundModalState.error)}</span></div>` : ''}

      <form id="kitchen-refund-form">
        <div class="field-group" style="margin-bottom: 12px;">
          <label>Quick Reason</label>
          <div class="kitchen-reason-chips">
            ${presets
              .map(
                (r) => `
                <button
                  type="button"
                  class="kitchen-prep-chip ${refundModalState.reason === r ? 'active' : ''}"
                  data-refund-reason="${escapeHtml(r)}"
                >
                  ${escapeHtml(r)}
                </button>
              `
              )
              .join('')}
          </div>
        </div>

        <div class="field-group" style="margin-bottom: 14px;">
          <label for="kitchen-refund-reason-input">Reason / Custom Note (shown to student)</label>
          <input
            id="kitchen-refund-reason-input"
            class="text-input"
            type="text"
            placeholder="e.g. Item out of stock"
            value="${escapeHtml(refundModalState.reason)}"
            required
          />
        </div>

        <div style="display: flex; gap: 10px; justify-content: flex-end;">
          <button type="button" id="cancel-refund-modal-btn" class="btn btn-secondary" ${refundModalState.submitting ? 'disabled' : ''}>
            Back
          </button>
          <button type="submit" id="confirm-refund-submit-btn" class="btn kitchen-danger-btn" ${refundModalState.submitting ? 'disabled' : ''}>
            ${refundModalState.submitting ? 'Processing Refund...' : `Confirm Refund (${formatMoney(total)})`}
          </button>
        </div>
      </form>
    </div>
  `;

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
}

function renderQrScannerModal() {
  const backdrop = document.getElementById('kitchen-qr-backdrop');
  const content = document.getElementById('kitchen-qr-content');
  if (!backdrop || !content) return;

  if (!isQrScannerOpen) {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    return;
  }

  content.innerHTML = `
    <div style="padding: 22px 24px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
        <div>
          <p class="eyebrow">COUNTER QR HANDOVER SCANNER</p>
          <h2 id="kitchen-qr-title" style="font-size: 20px; margin: 2px 0;">Scan Student Pickup QR</h2>
          <p style="font-size: 12.5px; color: var(--ink-secondary); margin: 2px 0 0;">
            Verifies Order Ready status live in Firestore and blocks duplicate/cancelled claims.
          </p>
        </div>
        <button type="button" id="close-qr-scanner-btn" class="icon-btn" aria-label="Close scanner">✕</button>
      </div>

      ${qrScanFeedback
        ? `
          <div class="kitchen-scan-result ${qrScanFeedback.type === 'success' ? 'is-success' : 'is-error'}" role="alert">
            ${qrScanFeedback.type === 'success'
              ? `<div class="glass-confirmed-circle" style="width: 48px; height: 48px; flex-shrink: 0;">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="width: 24px; height: 24px;">
                    <path class="glass-confirmed-check-path" d="M20 6 9 17 4 12" />
                  </svg>
                 </div>`
              : `<div class="kitchen-scan-error-icon">!</div>`
            }
            <div>
              <strong>${escapeHtml(qrScanFeedback.title)}</strong>
              <div>${escapeHtml(qrScanFeedback.message)}</div>
            </div>
          </div>
        `
        : ''
      }

      <div id="kitchen-qr-reader" class="kitchen-qr-reader-box"></div>

      <form id="kitchen-manual-qr-form" style="margin-top: 12px; display: flex; gap: 8px;">
        <input
          id="kitchen-manual-token-input"
          class="text-input"
          type="text"
          placeholder="Or type Token ID (e.g. CR-512) or paste QR JSON"
        />
        <button type="submit" class="btn kitchen-espresso-btn" ${isProcessingScan ? 'disabled' : ''}>
          ${isProcessingScan ? 'Checking...' : 'Verify'}
        </button>
      </form>
    </div>
  `;

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
}

function renderCardActions(order, stage, { compact = false, prepMins = 10 } = {}) {
  const isBusy = updatingOrderIds.has(order.id);
  const alreadyRefunded = order.refundStatus === 'refunded';
  const prepEditorOpen = expandedPrepOrderIds.has(order.id);

  if (stage === 'incoming') {
    return `
      <div class="kitchen-shortcut-group">
        <button
          type="button"
          class="kitchen-shortcut-btn is-danger"
          data-open-refund="${escapeHtml(order.id)}"
          data-refund-status="Rejected"
          title="Reject & Refund"
          aria-label="Reject and refund order #${escapeHtml(order.id)}"
          ${isBusy || alreadyRefunded ? 'disabled' : ''}
        >
          ${X_ICON}<span>${compact ? 'Reject' : 'Reject & Refund'}</span>
        </button>
        <button
          type="button"
          class="kitchen-shortcut-btn is-espresso"
          data-open-alert="${escapeHtml(order.id)}"
          title="Accept & Set Prep Time"
          aria-label="Accept order #${escapeHtml(order.id)}"
          ${isBusy ? 'disabled' : ''}
        >
          ${CHECK_ICON}<span>${compact ? 'Accept' : 'Accept & Set Time'}</span>
        </button>
      </div>
    `;
  }

  if (stage === 'preparing') {
    return `
      <div class="kitchen-shortcut-group">
        <button
          type="button"
          class="kitchen-shortcut-btn is-subtle ${prepEditorOpen ? 'is-active' : ''}"
          data-toggle-prep-editor="${escapeHtml(order.id)}"
          title="Change approx. prep time"
          aria-label="Change prep time for #${escapeHtml(order.id)}"
          aria-expanded="${prepEditorOpen ? 'true' : 'false'}"
          ${isBusy ? 'disabled' : ''}
        >
          ${CLOCK_ICON}<span>${prepMins}m</span>
        </button>
        <button
          type="button"
          class="kitchen-shortcut-btn is-danger"
          data-open-refund="${escapeHtml(order.id)}"
          data-refund-status="Cancelled"
          title="Cancel & Refund"
          aria-label="Cancel and refund order #${escapeHtml(order.id)}"
          ${isBusy || alreadyRefunded ? 'disabled' : ''}
        >
          ${X_ICON}<span>Refund</span>
        </button>
        <button
          type="button"
          class="kitchen-shortcut-btn is-espresso"
          data-kitchen-action="ready"
          data-order-id="${escapeHtml(order.id)}"
          title="Mark Order Ready"
          aria-label="Mark order #${escapeHtml(order.id)} ready"
          ${isBusy ? 'disabled' : ''}
        >
          ${CHECK_ICON}<span>${isBusy ? '...' : 'Ready'}</span>
        </button>
      </div>
    `;
  }

  if (stage === 'ready') {
    return `
      <div class="kitchen-shortcut-group">
        <button
          type="button"
          class="kitchen-shortcut-btn is-danger"
          data-open-refund="${escapeHtml(order.id)}"
          data-refund-status="Cancelled"
          title="Cancel & Refund"
          aria-label="Cancel and refund order #${escapeHtml(order.id)}"
          ${isBusy || alreadyRefunded ? 'disabled' : ''}
        >
          ${X_ICON}<span>Refund</span>
        </button>
        <button
          type="button"
          class="kitchen-shortcut-btn is-subtle"
          data-open-qr-scanner="true"
          title="Scan Pickup QR"
          aria-label="Scan pickup QR"
          ${isBusy ? 'disabled' : ''}
        >
          ${QR_ICON}<span>QR</span>
        </button>
        <button
          type="button"
          class="kitchen-shortcut-btn is-espresso"
          data-kitchen-action="pickup"
          data-order-id="${escapeHtml(order.id)}"
          title="Manual Handover (Picked Up)"
          aria-label="Mark order #${escapeHtml(order.id)} picked up"
          ${isBusy ? 'disabled' : ''}
        >
          ${CHECK_ICON}<span>${isBusy ? '...' : 'Done'}</span>
        </button>
      </div>
    `;
  }

  if (stage === 'cancelled') {
    return `
      <span class="status-pill" style="background: rgba(254, 226, 226, 0.9); color: #b91c1c;">
        ${escapeHtml(order.status)} · Refunded (${escapeHtml(order.refundId || 'Wallet')})
      </span>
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
          Enter the Kitchen Staff PIN to unlock live order alerts, audio chimes, refund controls, and pickup QR scanning.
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

function filterOrdersBySearchQuery(orderList) {
  const rawQuery = String(tabSearchQuery || '').trim().toLowerCase();
  if (!rawQuery) return orderList;
  const cleanQuery = rawQuery.replace(/^#/, '');
  return orderList.filter((order) => {
    const idMatch = String(order.id || '').toLowerCase().includes(cleanQuery);
    if (idMatch) return true;
    const items = Array.isArray(order.items) ? order.items : [];
    return items.some((item) => String(item.name || '').toLowerCase().includes(rawQuery));
  });
}

function getTabEmptyMarkup(tabLabel, totalInTab) {
  if (totalInTab > 0 && tabSearchQuery) {
    return `
      <div class="empty-state">
        <h3>No matches for "${escapeHtml(tabSearchQuery)}"</h3>
        <p>Try another order token (#CR-...) or dish name.</p>
      </div>
    `;
  }
  return `
    <div class="empty-state">
      <h3>No orders in "${escapeHtml(tabLabel)}"</h3>
      <p>Incoming prepaid orders will trigger a loud chime and popup automatically.</p>
    </div>
  `;
}

function updateActiveTabOrdersGrid() {
  const tabLabels = {
    incoming: 'Incoming',
    preparing: 'Preparing',
    ready: 'Ready for Pickup',
    pickedup: 'Picked Up',
    cancelled: 'Rejected / Cancelled'
  };
  const stageOrders = orders.filter((o) => normalizeKitchenStage(o) === activeTab);
  const filtered = filterOrdersBySearchQuery(stageOrders);
  const container = document.getElementById('kitchen-orders-stage-body');
  if (container) {
    container.innerHTML =
      filtered.length === 0
        ? getTabEmptyMarkup(tabLabels[activeTab] || activeTab, stageOrders.length)
        : `
          <div class="kitchen-orders-grid">
            ${filtered.map((ord) => renderKitchenOrderCard(ord, { compact: true })).join('')}
          </div>
        `;
  }
}

function renderTabSearchSlotHtml() {
  if (tabSearchOpen) {
    return `
      <div class="kitchen-tab-search-box">
        <input
          id="kitchen-tab-search-input"
          class="kitchen-lane-search-input"
          type="search"
          placeholder="#Token or dish..."
          value="${escapeHtml(tabSearchQuery)}"
          aria-label="Search orders by token or item"
        />
        <button
          type="button"
          class="kitchen-lane-search-close"
          data-close-tab-search="true"
          aria-label="Close search"
          title="Clear & close search"
        >✕</button>
      </div>
    `;
  }
  return `
    <button
      type="button"
      class="kitchen-tab-search-btn"
      data-open-tab-search="true"
      aria-label="Search orders by order number or item"
      title="Search order # or item"
    >${SEARCH_ICON}</button>
  `;
}

function renderDashboard() {
  const startOfToday = getStartOfTodayMs();
  const todaysOrders = orders.filter((o) => getOrderCreatedMs(o) >= startOfToday);
  const todaysNetRevenue = todaysOrders
    .filter((o) => normalizeKitchenStage(o) !== 'cancelled' && o.refundStatus !== 'refunded')
    .reduce((sum, o) => sum + getOrderTotal(o), 0);

  const grouped = {
    incoming: [],
    preparing: [],
    ready: [],
    pickedup: [],
    cancelled: []
  };

  for (const order of orders) {
    grouped[normalizeKitchenStage(order)].push(order);
  }

  const activeInKitchenCount = grouped.incoming.length + grouped.preparing.length;
  const readyCount = grouped.ready.length;

  const tabs = [
    { id: 'incoming', label: 'Incoming', count: grouped.incoming.length },
    { id: 'preparing', label: 'Preparing', count: grouped.preparing.length },
    { id: 'ready', label: 'Ready for Pickup', count: grouped.ready.length },
    { id: 'pickedup', label: 'Picked Up', count: grouped.pickedup.length },
    { id: 'cancelled', label: 'Rejected / Cancelled', count: grouped.cancelled.length }
  ];

  const activeTabMeta = tabs.find((t) => t.id === activeTab) || tabs[0];
  const stageOrders = grouped[activeTab] || [];
  const currentOrders = filterOrdersBySearchQuery(stageOrders);

  return `
    <div class="menu-header-bar kitchen-top-bar">
      <div>
        <p class="eyebrow">LAKE VIEW CANTEEN · LIVE KITCHEN QUEUE</p>
        <h1>Kitchen Order Dashboard</h1>
      </div>
      <div class="kitchen-live-pill">
        <span class="status-dot"></span>
        <span>Real-Time Sync · Live Wait ~${liveKitchenWaitMinutes}m (Approx.)</span>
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
        <div class="metric-label">Today's Net Revenue</div>
        <div class="kitchen-stat-val">${formatMoney(todaysNetRevenue)}</div>
      </div>
    </section>

    <div class="kitchen-tabs-toolbar">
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
      <div class="kitchen-tab-search-wrap" id="kitchen-tab-search-slot">
        ${renderTabSearchSlotHtml()}
      </div>
    </div>

    <div id="kitchen-orders-stage-body">
      ${currentOrders.length === 0
        ? getTabEmptyMarkup(activeTabMeta.label, stageOrders.length)
        : `
          <div class="kitchen-orders-grid">
            ${currentOrders.map((ord) => renderKitchenOrderCard(ord, { compact: true })).join('')}
          </div>
        `}
    </div>
  `;
}

function renderKitchenOrderCard(order, { compact = false } = {}) {
  const stage = normalizeKitchenStage(order);
  const createdMs = getOrderCreatedMs(order);
  const { studentName, rollNumber } = getStudentDisplay(order);
  const items = Array.isArray(order.items) ? order.items : [];
  const total = getOrderTotal(order);
  const prepMins = getOrderPrepMinutes(order);
  const draftPrep = draftPrepMinutesByOrder.get(order.id) ?? prepMins;
  const estReadyMs = getOrderEstimatedReadyMs(order);
  const isBusy = updatingOrderIds.has(order.id);
  const prepEditorOpen = expandedPrepOrderIds.has(order.id);

  const statusBadgeText =
    stage === 'incoming'
      ? 'Confirmed'
      : stage === 'preparing'
        ? 'Preparing'
        : stage === 'ready'
          ? 'Ready'
          : stage === 'cancelled'
            ? order.status
            : 'Picked Up';
  const statusBadgeClass =
    stage === 'incoming'
      ? 'paid'
      : stage === 'preparing'
        ? 'preparing'
        : stage === 'ready'
          ? 'ready'
          : stage === 'pickedup'
            ? 'approved'
            : '';

  const compactPayLabel = isRazorpayOrder(order)
    ? `Razorpay${order.razorpayPaymentId || order.transactionId ? ` · ${String(order.razorpayPaymentId || order.transactionId).slice(-8)}` : ''}`
    : 'Wallet';

  return `
    <article class="order-card kitchen-order-card ${compact ? 'is-compact' : ''}">
      <div class="order-card-head">
        <div class="kitchen-card-identity">
          <span class="kitchen-token-badge ${compact ? 'is-compact' : ''}">#${escapeHtml(order.id)}</span>
          <div class="kitchen-student-meta">
            <div class="kitchen-student-name">${escapeHtml(studentName)}</div>
            <div class="kitchen-student-roll">
              <strong>${escapeHtml(rollNumber)}</strong> · ${formatClock(createdMs)}${stage === 'preparing' ? ` · Est. ${formatClock(estReadyMs)}` : ''}
            </div>
          </div>
        </div>
        <span class="status-pill ${statusBadgeClass}" ${stage === 'cancelled' ? 'style="background: #FEE2E2; color: #DC2626; border: 1px solid #DC2626; font-weight: 700;"' : ''}>${escapeHtml(statusBadgeText)}</span>
      </div>

      ${compact ? '' : `
        <div class="kitchen-order-submeta">
          <span>Placed: <strong>${formatClock(createdMs)}</strong></span>
          <span>·</span>
          <span>${escapeHtml(order.slotLabel || 'ASAP')}</span>
          <span>·</span>
          <span>${escapeHtml(order.counter || 'Counter A · Lake View')}</span>
        </div>
      `}

      <ul class="order-items-list kitchen-items-list ${compact ? 'is-compact' : ''}">
        ${items
          .map(
            (item) => `
            <li>
              <span class="kitchen-item-name ${compact ? 'is-compact' : ''}"><strong>${Number(item.qty) || 1}×</strong> ${escapeHtml(item.name)}</span>
              <span class="kitchen-item-line-total ${compact ? 'is-compact' : ''}">${formatMoney((Number(item.price) || 0) * (Number(item.qty) || 1))}</span>
            </li>
          `
          )
          .join('')}
      </ul>

      ${compact
        ? `
          <div class="kitchen-compact-meta-row">
            <span class="kitchen-pay-badge ${isRazorpayOrder(order) ? 'is-razorpay' : 'is-wallet'}">${escapeHtml(compactPayLabel)}</span>
            <span class="kitchen-compact-slot">${escapeHtml(order.slotLabel || 'ASAP')}</span>
          </div>
        `
        : renderPaymentBadge(order)
      }

      ${stage === 'preparing' && (prepEditorOpen || !compact)
        ? `
          <div class="kitchen-inline-prep-box is-compact">
            <div class="kitchen-inline-prep-head">
              <span>Approx. ~<strong>${prepMins}m</strong> · Ready <strong>${formatClock(estReadyMs)}</strong></span>
              <span class="kitchen-approx-note">Approx. only</span>
            </div>
            <div class="kitchen-inline-prep-controls">
              <button type="button" class="kitchen-mini-step" data-card-prep-delta="-5" data-order-id="${escapeHtml(order.id)}" ${isBusy ? 'disabled' : ''}>−5m</button>
              <button type="button" class="kitchen-mini-step" data-card-prep-delta="5" data-order-id="${escapeHtml(order.id)}" ${isBusy ? 'disabled' : ''}>+5m</button>
              <button type="button" class="kitchen-mini-step" data-card-prep-delta="10" data-order-id="${escapeHtml(order.id)}" ${isBusy ? 'disabled' : ''}>+10m</button>
              <input
                id="prep-input-${escapeHtml(order.id)}"
                class="text-input kitchen-prep-num"
                type="number"
                min="1"
                max="180"
                value="${draftPrep}"
                ${isBusy ? 'disabled' : ''}
              />
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-update-card-prep="${escapeHtml(order.id)}"
                ${isBusy ? 'disabled' : ''}
              >
                Set
              </button>
            </div>
          </div>
        `
        : stage === 'cancelled'
          ? `
            <div class="kitchen-cancelled-note">
              <strong>Reason:</strong> ${escapeHtml(order.cancelReason || 'Cancelled by canteen')}
              ${order.refundStatus === 'refunded' ? ` · <strong>Refunded:</strong> ${formatMoney(order.refundAmount || total)} (${escapeHtml(order.refundId || 'Credited')})` : ''}
            </div>
          `
          : ''
      }

      <div class="kitchen-card-footer ${compact ? 'is-compact' : ''}">
        <div class="kitchen-order-total ${compact ? 'is-compact' : ''}">
          ${compact ? '' : '<span>Order Total</span>'}
          <strong>${formatMoney(total)}</strong>
        </div>
        ${renderCardActions(order, stage, { compact, prepMins })}
      </div>
    </article>
  `;
}

function updateHeaderControls() {
  const clockEl = document.getElementById('kitchen-clock');
  if (clockEl) clockEl.textContent = formatClock(Date.now());

  const logoutBtn = document.getElementById('kitchen-logout-btn');
  if (logoutBtn) logoutBtn.classList.toggle('hidden', !isUnlocked);

  const testAlertBtn = document.getElementById('kitchen-test-alert-btn');
  if (testAlertBtn) testAlertBtn.classList.toggle('hidden', !isUnlocked);

  const menuCtrlBtn = document.getElementById('kitchen-menu-ctrl-btn');
  if (menuCtrlBtn) {
    menuCtrlBtn.classList.toggle('hidden', !isUnlocked);
    const unavailableCount = Object.keys(menuAvailability || {}).filter(
      (k) => menuAvailability[k] && menuAvailability[k].status && menuAvailability[k].status !== 'available'
    ).length;
    menuCtrlBtn.textContent = unavailableCount > 0 ? `Menu Stock (${unavailableCount} Paused)` : 'Menu Stock';
    menuCtrlBtn.classList.toggle('is-active', unavailableCount > 0);
  }

  const complaintsBtn = document.getElementById('kitchen-complaints-btn');
  if (complaintsBtn) {
    complaintsBtn.classList.toggle('hidden', !isUnlocked);
    const openComplaints = complaintsList.filter((c) => (c.status || 'Open') !== 'Resolved').length;
    complaintsBtn.textContent = openComplaints > 0 ? `Complaints (${openComplaints})` : 'Complaints';
  }

  const bugsBtn = document.getElementById('kitchen-bugs-btn');
  if (bugsBtn) {
    bugsBtn.classList.toggle('hidden', !isUnlocked);
    const openBugs = bugReportsList.filter((b) => (b.status || 'Open') !== 'Resolved').length;
    bugsBtn.textContent = openBugs > 0 ? `Bug Reports (${openBugs})` : 'Bug Reports';
  }

  const alwaysOnCamBtn = document.getElementById('kitchen-always-on-cam-btn');
  if (alwaysOnCamBtn) {
    alwaysOnCamBtn.classList.toggle('hidden', !isUnlocked);
    alwaysOnCamBtn.classList.toggle('is-active', alwaysOnCameraEnabled);
    alwaysOnCamBtn.classList.add('kitchen-cam-toggle-btn');
    alwaysOnCamBtn.textContent = alwaysOnCameraEnabled
      ? 'Always-On Camera: ON'
      : 'Always-On Camera: OFF';
    alwaysOnCamBtn.setAttribute('aria-pressed', alwaysOnCameraEnabled ? 'true' : 'false');
  }

  const scannerBtn = document.getElementById('kitchen-open-scanner-btn');
  if (scannerBtn) scannerBtn.classList.toggle('hidden', !isUnlocked);

  const waitPill = document.getElementById('kitchen-live-wait-pill');
  if (waitPill) waitPill.classList.toggle('hidden', !isUnlocked);

  const waitVal = document.getElementById('kitchen-live-wait-val');
  if (waitVal) waitVal.textContent = `~${liveKitchenWaitMinutes}m`;

  const audioUnlockPill = document.getElementById('kitchen-audio-unlock-pill');
  if (audioUnlockPill) {
    const audioNotRunning = !audioCtx || audioCtx.state !== 'running';
    audioUnlockPill.classList.toggle('hidden', !isUnlocked || !soundEnabled || !audioNotRunning);
  }

  const soundBtn = document.getElementById('kitchen-sound-btn');
  if (soundBtn) {
    soundBtn.textContent = soundEnabled ? 'Sound: ON' : 'Sound: OFF';
    soundBtn.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
  }
}

function render() {
  updateHeaderControls();
  syncDockedScannerMount();
  const main = document.getElementById('kitchen-main');
  if (!main) return;
  const savedScrolls = {};
  main.querySelectorAll('[data-lane-scroll]').forEach((el) => {
    savedScrolls[el.dataset.laneScroll] = el.scrollTop;
  });
  const activeEl = document.activeElement;
  const activeId = activeEl && activeEl.id && main.contains(activeEl) ? activeEl.id : '';
  const activeSelStart =
    activeEl && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
  const activeSelEnd =
    activeEl && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;

  main.innerHTML = isUnlocked ? renderDashboard() : renderLoginGate();
  main.querySelectorAll('[data-lane-scroll]').forEach((el) => {
    const prev = savedScrolls[el.dataset.laneScroll];
    if (typeof prev === 'number' && prev > 0) el.scrollTop = prev;
  });
  if (activeId) {
    const restored = document.getElementById(activeId);
    if (restored) {
      restored.focus({ preventScroll: true });
      if (activeSelStart !== null && typeof restored.setSelectionRange === 'function') {
        try {
          restored.setSelectionRange(activeSelStart, activeSelEnd ?? activeSelStart);
        } catch { }
      }
    }
  }
}

// ==========================================
// Event Delegation
// ==========================================
document.addEventListener('click', async (e) => {
  const openSearchBtn = e.target.closest('[data-open-tab-search]');
  if (openSearchBtn) {
    tabSearchOpen = true;
    const slot = document.getElementById('kitchen-tab-search-slot');
    if (slot) {
      slot.innerHTML = renderTabSearchSlotHtml();
    } else {
      render();
    }
    const inputEl = document.getElementById('kitchen-tab-search-input');
    if (inputEl) inputEl.focus();
    return;
  }

  const closeSearchBtn = e.target.closest('[data-close-tab-search]');
  if (closeSearchBtn) {
    tabSearchOpen = false;
    tabSearchQuery = '';
    const slot = document.getElementById('kitchen-tab-search-slot');
    if (slot) {
      slot.innerHTML = renderTabSearchSlotHtml();
    }
    updateActiveTabOrdersGrid();
    return;
  }

  const togglePrepBtn = e.target.closest('[data-toggle-prep-editor]');
  if (togglePrepBtn) {
    const orderId = togglePrepBtn.dataset.togglePrepEditor;
    if (orderId) {
      if (expandedPrepOrderIds.has(orderId)) expandedPrepOrderIds.delete(orderId);
      else expandedPrepOrderIds.add(orderId);
      updateActiveTabOrdersGrid();
    }
    return;
  }

  const tabBtn = e.target.closest('[data-kitchen-tab]');
  if (tabBtn) {
    activeTab = tabBtn.dataset.kitchenTab || 'incoming';
    render();
    return;
  }

  const actionBtn = e.target.closest('[data-kitchen-action]');
  if (actionBtn) {
    unlockAudioContext();
    const act = actionBtn.dataset.kitchenAction;
    const orderId = actionBtn.dataset.orderId;
    if (act === 'ready') await transitionOrderStage(orderId, 'Order Ready');
    else if (act === 'pickup') await transitionOrderStage(orderId, 'Picked Up');
    return;
  }

  const openAlertBtn = e.target.closest('[data-open-alert]');
  if (openAlertBtn) {
    unlockAudioContext();
    const orderId = openAlertBtn.dataset.openAlert;
    const ord = orders.find((o) => o.id === orderId);
    if (ord) {
      activeAlertOrderId = orderId;
      alertModalPrepMinutes = getOrderPrepMinutes(ord);
      renderNewOrderAlertModal();
    }
    return;
  }

  const alertPresetBtn = e.target.closest('[data-alert-prep]');
  if (alertPresetBtn) {
    alertModalPrepMinutes = Number(alertPresetBtn.dataset.alertPrep) || 10;
    renderNewOrderAlertModal();
    return;
  }

  const alertStepBtn = e.target.closest('[data-alert-prep-step]');
  if (alertStepBtn) {
    const delta = Number(alertStepBtn.dataset.alertPrepStep) || 0;
    alertModalPrepMinutes = Math.max(1, Math.min(120, alertModalPrepMinutes + delta));
    renderNewOrderAlertModal();
    return;
  }

  if (e.target.id === 'new-order-accept-btn' && activeAlertOrderId) {
    const numInput = document.getElementById('new-order-prep-input');
    const mins = numInput ? Number(numInput.value) : alertModalPrepMinutes;
    await acceptOrderWithPrepTime(activeAlertOrderId, mins);
    return;
  }

  if (e.target.id === 'new-order-reject-btn' && activeAlertOrderId) {
    const targetOrderId = activeAlertOrderId;
    stopRepeatingLoudAlert();
    activeAlertOrderId = null;
    renderNewOrderAlertModal();
    refundModalState = {
      orderId: targetOrderId,
      targetStatus: 'Rejected',
      reason: 'Item out of stock',
      submitting: false,
      error: ''
    };
    renderRefundModal();
    return;
  }

  const cardPrepDeltaBtn = e.target.closest('[data-card-prep-delta]');
  if (cardPrepDeltaBtn) {
    const orderId = cardPrepDeltaBtn.dataset.orderId;
    const delta = Number(cardPrepDeltaBtn.dataset.cardPrepDelta) || 0;
    const ord = orders.find((o) => o.id === orderId);
    const current = draftPrepMinutesByOrder.get(orderId) ?? getOrderPrepMinutes(ord);
    const nextVal = Math.max(1, Math.min(180, current + delta));
    draftPrepMinutesByOrder.set(orderId, nextVal);
    await updateOrderApproxPrepTime(orderId, nextVal);
    return;
  }

  const updateCardPrepBtn = e.target.closest('[data-update-card-prep]');
  if (updateCardPrepBtn) {
    const orderId = updateCardPrepBtn.dataset.updateCardPrep;
    const inputEl = document.getElementById(`prep-input-${orderId}`);
    const val = Number(inputEl ? inputEl.value : 10);
    await updateOrderApproxPrepTime(orderId, val);
    return;
  }

  const openRefundBtn = e.target.closest('[data-open-refund]');
  if (openRefundBtn) {
    const orderId = openRefundBtn.dataset.openRefund;
    const targetStatus = openRefundBtn.dataset.refundStatus || 'Cancelled';
    refundModalState = {
      orderId,
      targetStatus,
      reason: 'Item out of stock',
      submitting: false,
      error: ''
    };
    renderRefundModal();
    return;
  }

  const reasonPresetBtn = e.target.closest('[data-refund-reason]');
  if (reasonPresetBtn && refundModalState && !refundModalState.submitting) {
    refundModalState.reason = reasonPresetBtn.dataset.refundReason || '';
    renderRefundModal();
    return;
  }

  if (
    (e.target.id === 'close-refund-modal-btn' ||
      e.target.id === 'cancel-refund-modal-btn' ||
      e.target.id === 'kitchen-refund-backdrop') &&
    refundModalState &&
    !refundModalState.submitting
  ) {
    refundModalState = null;
    renderRefundModal();
    return;
  }

  if (e.target.id === 'kitchen-always-on-cam-btn') {
    unlockAudioContext();
    alwaysOnCameraEnabled = !alwaysOnCameraEnabled;
    if (!alwaysOnCameraEnabled) {
      dockedScanFeedback = null;
      await stopDockedQrCamera();
    }
    updateHeaderControls();
    syncDockedScannerMount();
    showToast(
      alwaysOnCameraEnabled
        ? 'Always-On QR Camera activated (3s per-token cooldown)'
        : 'Always-On QR Camera turned off'
    );
    return;
  }

  if (e.target.id === 'kitchen-docked-close-btn') {
    alwaysOnCameraEnabled = false;
    dockedScanFeedback = null;
    await stopDockedQrCamera();
    updateHeaderControls();
    syncDockedScannerMount();
    showToast('Always-On QR Camera turned off');
    return;
  }

  if (e.target.id === 'kitchen-audio-unlock-pill') {
    unlockAudioContext();
    playLoudKitchenBell();
    updateHeaderControls();
    showToast('Kitchen audio alerts unlocked!');
    return;
  }

  if (e.target.id === 'kitchen-open-scanner-btn' || e.target.closest('[data-open-qr-scanner]')) {
    unlockAudioContext();
    await openQrScannerModal();
    return;
  }

  if (e.target.id === 'close-qr-scanner-btn' || e.target.id === 'kitchen-qr-backdrop') {
    await closeQrScannerModal();
    return;
  }

  if (e.target.id === 'kitchen-wait-dec-btn') {
    await updateLiveKitchenWait(liveKitchenWaitMinutes - 2);
    return;
  }

  if (e.target.id === 'kitchen-wait-inc-btn') {
    await updateLiveKitchenWait(liveKitchenWaitMinutes + 2);
    return;
  }

  if (e.target.id === 'kitchen-test-alert-btn') {
    unlockAudioContext();
    playLoudKitchenBell();
    showToast('Loud kitchen alert tone tested!');
    return;
  }

  if (e.target.id === 'kitchen-sound-btn') {
    soundEnabled = !soundEnabled;
    localStorage.setItem(SOUND_PREF_KEY, String(soundEnabled));
    if (soundEnabled) {
      unlockAudioContext();
      playLoudKitchenBell();
    } else {
      stopRepeatingLoudAlert();
    }
    updateHeaderControls();
    showToast(soundEnabled ? 'Kitchen alert sound ON' : 'Kitchen alert sound OFF');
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

  if (e.target.id === 'kitchen-menu-ctrl-btn') {
    isMenuStockModalOpen = true;
    renderMenuStockModal();
    return;
  }

  if (e.target.id === 'kitchen-complaints-btn') {
    isComplaintsModalOpen = true;
    renderComplaintsModal();
    return;
  }

  if (
    e.target.id === 'close-complaints-modal-btn' ||
    e.target.id === 'kitchen-complaints-backdrop'
  ) {
    isComplaintsModalOpen = false;
    renderComplaintsModal();
    return;
  }

  if (e.target.id === 'kitchen-bugs-btn') {
    isBugsModalOpen = true;
    renderBugReportsModal();
    return;
  }

  if (
    e.target.id === 'close-bugs-modal-btn' ||
    e.target.id === 'kitchen-bugs-backdrop'
  ) {
    isBugsModalOpen = false;
    renderBugReportsModal();
    return;
  }

  const complaintsFilterBtn = e.target.closest('[data-complaints-filter]');
  if (complaintsFilterBtn) {
    complaintsFilter = complaintsFilterBtn.dataset.complaintsFilter || 'Open';
    renderComplaintsModal();
    return;
  }

  const bugsFilterBtn = e.target.closest('[data-bugs-filter]');
  if (bugsFilterBtn) {
    bugsFilter = bugsFilterBtn.dataset.bugsFilter || 'Open';
    renderBugReportsModal();
    return;
  }

  const ticketActionBtn = e.target.closest('[data-ticket-collection]');
  if (ticketActionBtn) {
    const col = ticketActionBtn.dataset.ticketCollection;
    const id = ticketActionBtn.dataset.ticketId;
    const nextStatus = ticketActionBtn.dataset.ticketNext;
    if (col && id && nextStatus) {
      await updateSupportTicketStatus(col, id, nextStatus);
    }
    return;
  }

  if (
    e.target.id === 'close-menu-stock-btn' ||
    e.target.id === 'kitchen-menu-backdrop'
  ) {
    isMenuStockModalOpen = false;
    renderMenuStockModal();
    return;
  }

  if (e.target.id === 'reset-all-menu-stock-btn') {
    await resetAllDishAvailability();
    return;
  }

  const dishStatusBtn = e.target.closest('[data-dish-status]');
  if (dishStatusBtn) {
    const dishId = dishStatusBtn.dataset.dishId;
    const status = dishStatusBtn.dataset.dishStatus;
    if (dishId && status) {
      const timeInput = document.getElementById(`dish-avail-time-${dishId}`);
      const rawTime = timeInput ? timeInput.value : getDefaultTimeValueForDish(dishId);
      if (status === 'available_from' && !String(rawTime || '').trim()) {
        showToast('Please select a time first.');
        return;
      }
      await updateDishMenuStatus(dishId, { status, availableFrom: rawTime });
    }
    return;
  }

  if (e.target.id === 'kitchen-logout-btn') {
    stopRepeatingLoudAlert();
    activeAlertOrderId = null;
    alertQueue = [];
    refundModalState = null;
    isMenuStockModalOpen = false;
    isComplaintsModalOpen = false;
    isBugsModalOpen = false;
    alwaysOnCameraEnabled = false;
    dockedScanFeedback = null;
    await stopDockedQrCamera();
    await closeQrScannerModal();
    if (unsubscribeOrders) {
      unsubscribeOrders();
      unsubscribeOrders = null;
    }
    if (unsubscribeKitchenSettings) {
      unsubscribeKitchenSettings();
      unsubscribeKitchenSettings = null;
    }
    if (unsubscribeMenuAvailability) {
      unsubscribeMenuAvailability();
      unsubscribeMenuAvailability = null;
    }
    if (unsubscribeComplaints) {
      unsubscribeComplaints();
      unsubscribeComplaints = null;
    }
    if (unsubscribeBugReports) {
      unsubscribeBugReports();
      unsubscribeBugReports = null;
    }
    isUnlocked = false;
    orders = [];
    complaintsList = [];
    bugReportsList = [];
    pinDraft = '';
    pinError = '';
    localStorage.removeItem(KITCHEN_AUTH_FLAG_KEY);
    if (kitchenAuth && kitchenAuth.currentUser) {
      await signOut(kitchenAuth).catch(() => {});
    }
    renderNewOrderAlertModal();
    renderRefundModal();
    renderMenuStockModal();
    renderComplaintsModal();
    renderBugReportsModal();
    render();
    showToast('Signed out of Kitchen Portal');
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'kitchen-menu-search-input') {
    menuStockSearchQuery = e.target.value;
    const listBody = document.getElementById('kitchen-menu-list-body');
    if (listBody) listBody.innerHTML = renderMenuDishRowsHtml();
    return;
  }
  if (e.target.dataset && e.target.dataset.dishAvailTime) {
    draftAvailableFromByDish.set(e.target.dataset.dishAvailTime, e.target.value);
    return;
  }
  if (e.target.id === 'kitchen-tab-search-input') {
    tabSearchQuery = e.target.value;
    updateActiveTabOrdersGrid();
    return;
  }
  if (e.target.id === 'kitchen-pin-input') {
    pinDraft = e.target.value;
    if (pinError) {
      pinError = '';
      document.querySelectorAll('.kitchen-gate-card .auth-alert.error').forEach((el) => el.remove());
    }
  } else if (e.target.id === 'new-order-prep-input') {
    const val = Math.max(1, Math.min(120, Math.round(Number(e.target.value) || 1)));
    alertModalPrepMinutes = val;
  } else if (e.target.id === 'kitchen-refund-reason-input' && refundModalState) {
    refundModalState.reason = e.target.value;
  } else if (e.target.id && e.target.id.startsWith('prep-input-')) {
    const orderId = e.target.id.replace('prep-input-', '');
    const val = Math.max(1, Math.min(180, Math.round(Number(e.target.value) || 1)));
    draftPrepMinutesByOrder.set(orderId, val);
  }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id === 'kitchen-pin-form') {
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
      subscribeToKitchenSettings();
      subscribeToMenuAvailability();
      subscribeToComplaints();
      subscribeToBugReports();
      subscribeToAllOrders();
      showToast('Kitchen Staff Dashboard unlocked · Audio alerts armed');
    } catch (err) {
      pinError = err && err.message ? err.message : 'Unable to unlock Kitchen Dashboard.';
    } finally {
      isSubmittingPin = false;
      render();
    }
  } else if (e.target.id === 'kitchen-refund-form' && refundModalState) {
    e.preventDefault();
    if (refundModalState.submitting) return;
    refundModalState.submitting = true;
    refundModalState.error = '';
    renderRefundModal();

    try {
      const reasonInput = document.getElementById('kitchen-refund-reason-input');
      const finalReason = String(reasonInput ? reasonInput.value : refundModalState.reason).trim();
      const result = await processOrderRefund({
        orderId: refundModalState.orderId,
        targetStatus: refundModalState.targetStatus,
        reason: finalReason || 'Cancelled by canteen kitchen'
      });
      const doneId = refundModalState.orderId;
      refundModalState = null;
      renderRefundModal();
      showToast(`Order #${doneId} refunded (${formatMoney(result.amount)} via ${result.method} · ${result.refundId})`);
    } catch (err) {
      refundModalState.submitting = false;
      refundModalState.error = err && err.message ? err.message : 'Refund failed. Please verify and retry.';
      renderRefundModal();
    }
  } else if (e.target.id === 'kitchen-manual-qr-form') {
    e.preventDefault();
    const inputEl = document.getElementById('kitchen-manual-token-input');
    if (inputEl && inputEl.value.trim()) {
      await verifyAndCompleteQrPickup(inputEl.value.trim());
    }
  } else if (e.target.id === 'kitchen-docked-manual-form') {
    e.preventDefault();
    const inputEl = document.getElementById('kitchen-docked-token-input');
    if (inputEl && inputEl.value.trim()) {
      await handleDockedQrDecode(inputEl.value.trim());
      inputEl.value = '';
    }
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
          subscribeToKitchenSettings();
          subscribeToMenuAvailability();
          subscribeToComplaints();
          subscribeToBugReports();
          subscribeToAllOrders();
          render();
          return;
        }
      } catch {
        // Fallback to PIN gate
      }
    }
    if (!user && isUnlocked) {
      stopRepeatingLoudAlert();
      alwaysOnCameraEnabled = false;
      stopDockedQrCamera();
      isUnlocked = false;
      orders = [];
      if (unsubscribeOrders) {
        unsubscribeOrders();
        unsubscribeOrders = null;
      }
      if (unsubscribeKitchenSettings) {
        unsubscribeKitchenSettings();
        unsubscribeKitchenSettings = null;
      }
      if (unsubscribeMenuAvailability) {
        unsubscribeMenuAvailability();
        unsubscribeMenuAvailability = null;
      }
      if (unsubscribeComplaints) {
        unsubscribeComplaints();
        unsubscribeComplaints = null;
      }
      if (unsubscribeBugReports) {
        unsubscribeBugReports();
        unsubscribeBugReports = null;
      }
      complaintsList = [];
      bugReportsList = [];
      isMenuStockModalOpen = false;
      isComplaintsModalOpen = false;
      isBugsModalOpen = false;
      renderMenuStockModal();
      renderComplaintsModal();
      renderBugReportsModal();
      render();
    }
  });
}

setInterval(updateHeaderControls, 20000);
render();
