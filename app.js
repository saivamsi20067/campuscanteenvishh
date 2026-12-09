import { DISHES, ALLERGENS, PICKUP_SLOTS } from './data.js';
import {
  auth,
  db,
  isFirebaseConfigured,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
  query,
  where,
  orderBy,
  serverTimestamp,
  increment
} from './firebase-config.js';

const STORAGE_KEY = 'vishnu_canoe_cuisine_v1';
const API_BASE_URL = 'https://campuscanteenvishh.vercel.app';
const CAMPUS_EMAIL_REGEX = /^[a-z0-9._%+-]+@vishnu\.edu\.in$/i;

function isValidCampusEmail(email) {
  return CAMPUS_EMAIL_REGEX.test(String(email || '').trim());
}

function validateStrongPassword(password) {
  const pw = String(password || '');
  if (pw.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(pw)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(pw)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/\d/.test(pw)) {
    return 'Password must include at least one number.';
  }
  if (!/[^A-Za-z0-9]/.test(pw)) {
    return 'Password must include at least one special character.';
  }
  return '';
}

const ICONS = {
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
  ready: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17h18"/><path d="M5 17a7 7 0 0 1 14 0"/><path d="M12 10V7"/><path d="M10 7h4"/></svg>`,
  qr: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M19 14v3"/><path d="M14 19h7"/></svg>`,
  mail: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/></svg>`,
  phone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`
};

const UPI_PRIMARY_APPS = [
  {
    id: 'GPay',
    label: 'Google Pay',
    icon: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>`
  },
  {
    id: 'PhonePe',
    label: 'PhonePe',
    icon: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#5F259F"/><path fill="#FFFFFF" d="M15.4 7.5H9.2v1.8h2v1.6c0 1.9-1 3.1-2.5 3.6l.9 1.7c1.4-.5 2.4-1.5 2.9-2.8v4.1h1.9V9.3h1v-1.8zm-2.9 3.4V9.3h-1.6v1.6c0 .9.3 1.5.8 1.8.5-.3.8-.9.8-1.8z"/></svg>`
  },
  {
    id: 'Paytm',
    label: 'Paytm',
    icon: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="4" fill="#002970"/><path fill="#FFFFFF" d="M5.2 15V9.2h2.2c1.2 0 1.9.7 1.9 1.7 0 1-.7 1.7-1.9 1.7H6.6V15H5.2zm1.4-3.6h.7c.5 0 .8-.2.8-.6s-.3-.6-.8-.6h-.7v1.2z"/><path fill="#00BAF2" d="M10.4 15v-4.2h1.3v.6c.3-.4.8-.7 1.4-.7 1.1 0 1.8.7 1.8 1.9V15h-1.4v-2.1c0-.6-.3-.9-.8-.9-.5 0-.9.3-.9.9V15h-1.4zm5.4-4.2h1.4v1.7h1.6v1.1h-1.6V15h-1.4v-4.2z"/></svg>`
  }
];

const UPI_OTHER_APPS = ['BHIM', 'Amazon Pay', 'CRED Pay'];

const HERO_TITLES = [
  'Fresh and Hot Food',
  'Healthy Fruit Juices',
  'Cool Ice Creams',
  'Tasty Biryani',
  'Snack Craves'
];

function getAccountStorageKey(uid) {
  return `${STORAGE_KEY}_acct_${uid}`;
}

function loadAccountScopedState(uid) {
  const emptyScoped = {
    orders: [],
    paymentMethod: 'zuelpay',
    upiApp: 'GPay',
    upiId: '',
    walletTransactions: [],
    cart: null
  };
  if (!uid) return emptyScoped;
  try {
    const raw = localStorage.getItem(getAccountStorageKey(uid));
    if (!raw) return emptyScoped;
    const parsed = JSON.parse(raw);
    return {
      orders: Array.isArray(parsed.orders)
        ? parsed.orders.filter((o) => o && o.uid === uid)
        : [],
      paymentMethod: parsed.paymentMethod === 'wallet' ? 'wallet' : 'zuelpay',
      upiApp: parsed.upiApp || 'GPay',
      upiId: typeof parsed.upiId === 'string' ? parsed.upiId : '',
      walletTransactions: Array.isArray(parsed.walletTransactions)
        ? parsed.walletTransactions.filter((t) => t && (!t.uid || t.uid === uid))
        : [],
      cart: parsed.cart && typeof parsed.cart === 'object' ? parsed.cart : null
    };
  } catch {
    return emptyScoped;
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const savedUser =
        parsed.user && (!isFirebaseConfigured() || parsed.user.isFirebaseUser)
          ? parsed.user
          : null;
      const scoped = savedUser && savedUser.uid ? loadAccountScopedState(savedUser.uid) : null;
      return {
        view: parsed.view || 'welcome',
        user: savedUser,
        cart: (scoped && scoped.cart) || parsed.cart || {},
        orders: scoped ? scoped.orders : [],
        category: 'All',
        search: '',
        avoidAllergens: parsed.avoidAllergens || [],
        hideFlagged: Boolean(parsed.hideFlagged),
        selectedSlot: parsed.selectedSlot || 'asap',
        customTime: parsed.customTime || '',
        paymentMethod: scoped ? scoped.paymentMethod : 'zuelpay',
        upiApp: scoped ? scoped.upiApp : 'GPay',
        upiId: scoped ? scoped.upiId : '',
        walletTransactions: scoped ? scoped.walletTransactions : [],
        queueBufferMinutes: 2
      };
    }
  } catch {
    // Fallback to initial state
  }
  return {
    view: 'welcome',
    user: null,
    cart: {},
    orders: [],
    category: 'All',
    search: '',
    avoidAllergens: [],
    hideFlagged: false,
    selectedSlot: 'asap',
    customTime: '',
    paymentMethod: 'zuelpay',
    upiApp: 'GPay',
    upiId: '',
    walletTransactions: [],
    queueBufferMinutes: 2
  };
}

let state = loadState();
let trayOpen = false;
let activeDishModalId = null;
let activeQrOrderId = null;
let activeInfoTopic = null;
let contactTicketId = '';
let isProcessingPayment = false;
let shouldAnimateView = true;
let authError = '';
let authNotFoundId = '';
let signupRole = 'Student';
let signupPrefillId = '';
let signupStep = 1;
let signupPending = null;
let signupOtpDelivery = '';
let forgotStep = 1;
let forgotResetEmail = '';
let forgotResetToken = '';
let heroTitleIdx = 0;
let heroRotatorTimer = null;
let isAuthSubmitting = false;
let isToppingUp = false;
let walletTopUpAmount = 500;
let walletTopUpError = '';
let isSyncingAuthSignup = false;
let activeZuelPayCheckout = null;
let zuelpayPollTimer = null;
let zuelpayCountdownTimer = null;
let isConfirmingZuelPay = false;
let zuelpayModalTab = 'upi';
let zuelpayModalStage = 'checkout';
let zuelpaySuccessInfo = null;
let zuelpayVpaStatus = null;
let zuelpayCardError = '';
let showOtherUpiApps = false;
let unsubscribeOrders = null;

function isMobileDevice() {
  return (
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent || ''
    ) ||
    (navigator.maxTouchPoints > 1 && window.innerWidth <= 900)
  );
}

function buildZuelPayUpiDeepLink({
  merchantVpa = 'svescanteen@zuelpay',
  amount,
  orderId,
  merchantName = 'Canoe and Cuisine SVES'
}) {
  const params = new URLSearchParams({
    pa: merchantVpa,
    pn: merchantName,
    tr: orderId,
    tn: `Campus Canteen Order ${orderId}`,
    am: Number(amount).toFixed(2),
    cu: 'INR'
  });
  return `upi://pay?${params.toString()}`;
}

function formatFirebaseError(err, fallback) {
  const code = err && err.code ? String(err.code) : '';
  const messages = {
    'auth/email-already-in-use': 'An account with this email already exists in Firebase Authentication.',
    'auth/invalid-email': 'Please enter a valid @vishnu.edu.in or campus email address.',
    'auth/weak-password': 'Password is too weak. Please choose at least 6 characters.',
    'auth/operation-not-allowed': 'Email/Password sign-in is not enabled in Firebase Authentication yet.',
    'auth/invalid-credential': 'Incorrect email or password. Please check your credentials.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/user-not-found': 'No Firebase account found for this email.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
    'auth/network-request-failed': 'Network error connecting to Firebase. Check your connection.',
    'permission-denied': 'Firestore rejected this write (permission-denied). Check firestore.rules or use an authorized backend.',
    'unavailable': 'Firestore is temporarily unavailable. Please try again.'
  };
  return messages[code] || (err && err.message) || fallback;
}

function getActiveUserUid() {
  if (isFirebaseConfigured()) {
    return (auth && auth.currentUser && auth.currentUser.uid) || '';
  }
  return (state.user && state.user.uid) || '';
}

function getActiveUserOrders() {
  const uid = getActiveUserUid();
  if (!uid) return [];
  return (Array.isArray(state.orders) ? state.orders : []).filter((o) => o && o.uid === uid);
}

function resetUserScopedSession({ preserveCart = false } = {}) {
  if (unsubscribeOrders) {
    unsubscribeOrders();
    unsubscribeOrders = null;
  }
  state.orders = [];
  state.walletTransactions = [];
  state.paymentMethod = 'zuelpay';
  state.upiApp = 'GPay';
  state.upiId = '';
  if (!preserveCart) {
    state.cart = {};
  }
  zuelpayVpaStatus = null;
  zuelpayCardError = '';
  zuelpaySuccessInfo = null;
  zuelpayModalStage = 'checkout';
  walletTopUpAmount = 500;
  walletTopUpError = '';
  if (activeQrOrderId) closeQrModal();
  if (activeZuelPayCheckout) closeZuelPayModal();
}

async function syncUserProfileFromFirestore(firebaseUser) {
  if (!firebaseUser || !db) return null;
  const targetUid = firebaseUser.uid;
  const prevUid = state.user && state.user.uid ? state.user.uid : '';

  if (prevUid !== targetUid) {
    resetUserScopedSession({ preserveCart: !prevUid });
    const scoped = loadAccountScopedState(targetUid);
    state.orders = scoped.orders;
    state.walletTransactions = scoped.walletTransactions;
    state.paymentMethod = scoped.paymentMethod;
    state.upiApp = scoped.upiApp;
    state.upiId = scoped.upiId;
    if (scoped.cart && (!state.cart || Object.keys(state.cart).length === 0)) {
      state.cart = scoped.cart;
    }
  } else {
    state.orders = (Array.isArray(state.orders) ? state.orders : []).filter(
      (o) => o && o.uid === targetUid
    );
  }

  const userRef = doc(db, 'users', targetUid);
  const snap = await getDoc(userRef);
  if (getActiveUserUid() && getActiveUserUid() !== targetUid) return null;
  if (snap.exists()) {
    const data = snap.data();
    state.user = {
      uid: targetUid,
      name: data.name || firebaseUser.displayName || 'Campus User',
      role: data.role || 'Student',
      campusId: data.campusId || 'CAMPUS',
      email: data.email || firebaseUser.email || '',
      balance: typeof data.balance === 'number' ? data.balance : 0,
      isFirebaseUser: true
    };
  } else {
    state.user = {
      uid: targetUid,
      name: firebaseUser.displayName || 'Campus User',
      role: 'Student',
      campusId: 'CAMPUS',
      email: firebaseUser.email || '',
      balance: 0,
      isFirebaseUser: true
    };
  }
  saveState();
  render();
  subscribeToUserOrders(targetUid);
  syncWalletHistory(targetUid);
  return state.user;
}

async function syncWalletHistory(uid) {
  if (!uid) return;
  try {
    const res = await fetch(`${API_BASE_URL}/api/zuelpay-initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'wallet-history', uid })
    });
    const data = await res.json().catch(() => ({}));
    if (getActiveUserUid() !== uid) return;
    if (res.ok && data.ok && Array.isArray(data.transactions)) {
      state.walletTransactions = data.transactions.filter(
        (t) => t && (!t.uid || t.uid === uid)
      );
      saveState();
      if (state.view === 'login' && state.user) renderMain();
    }
  } catch {
    // Keep local wallet history if backend unreachable
  }
}

function subscribeToUserOrders(uid) {
  if (!isFirebaseConfigured() || !db || !uid) return;
  if (unsubscribeOrders) {
    unsubscribeOrders();
    unsubscribeOrders = null;
  }

  const ordersQuery = query(
    collection(db, 'orders'),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc')
  );

  unsubscribeOrders = onSnapshot(
    ordersQuery,
    (snapshot) => {
      if (getActiveUserUid() !== uid) return;
      const remoteOrders = snapshot.empty
        ? []
        : snapshot.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((o) => !o.uid || o.uid === uid)
            .map((o) => ({ ...o, uid: o.uid || uid }));
      const remoteIds = new Set(remoteOrders.map((o) => o.id));
      const localOnly = state.orders.filter((o) => o && o.uid === uid && !remoteIds.has(o.id));
      state.orders = [...remoteOrders, ...localOnly];
      saveState();
      renderHeader();
      if (state.view === 'orders') renderMain();
    },
    (err) => {
      console.warn('Firestore orders subscription warning:', err && err.message ? err.message : err);
    }
  );
}

async function initiateWalletTopUpCheckout(rawAmount) {
  if (!state.user || isToppingUp) return;

  const amount = Math.round(Number(rawAmount));
  if (!Number.isFinite(amount) || amount < 10 || amount > 10000) {
    walletTopUpError = 'Enter a top-up amount between ₹10 and ₹10,000.';
    renderMain();
    return;
  }

  const uid = (auth && auth.currentUser && auth.currentUser.uid) || state.user.uid;
  if (!uid) {
    showToast('Please sign in with your campus account to top up your wallet.');
    return;
  }

  walletTopUpError = '';
  walletTopUpAmount = amount;
  isToppingUp = true;
  renderMain();

  try {
    const initiateRes = await fetch(`${API_BASE_URL}/api/zuelpay-initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'wallet-initiate',
        uid,
        amount,
        campusId: state.user.campusId,
        email: state.user.email,
        name: state.user.name,
        upiApp: state.upiApp || 'UPI'
      })
    });

    const session = await initiateRes.json().catch(() => ({}));
    if (!initiateRes.ok || !session.ok) {
      throw new Error(session.error || 'Could not initiate ZuelPay wallet top-up.');
    }

    openZuelPayModal(null, { ...session, purpose: 'wallet_topup', paymentMethod: 'upi' });
  } catch (err) {
    console.error('Wallet top-up initiation failed:', err);
    walletTopUpError = err && err.message ? err.message : 'Could not reach ZuelPay gateway.';
    showToast(walletTopUpError);
  } finally {
    isToppingUp = false;
    if (state.view === 'login') renderMain();
  }
}

async function dispatchSignupOtpEmail({ email, name, campusId }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  signupOtpDelivery = 'sending';
  authError = '';
  if (state.view === 'signup' && signupStep === 2) {
    renderMain();
  }

  let res;
  let data = {};
  try {
    res = await fetch(`${API_BASE_URL}/api/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, name, campusId })
    });
    data = await res.json().catch(() => ({}));
  } catch (err) {
    signupOtpDelivery = 'error';
    authError = err?.message
      ? `Could not reach the OTP email server (/api/send-otp): ${err.message}`
      : 'Could not reach the OTP email server (/api/send-otp). Please try again shortly.';
    if (state.view === 'signup' && signupStep === 2) {
      renderMain();
    }
    return;
  }

  if (!res.ok || (data.success !== true && data.ok !== true)) {
    signupOtpDelivery = 'error';
    authError = data.details
      ? `${data.error || 'Could not dispatch verification OTP email'}: ${data.details}`
      : data.error || 'Could not dispatch verification OTP email.';
    if (state.view === 'signup' && signupStep === 2) {
      renderMain();
    }
    return;
  }

  signupOtpDelivery = 'sent';
  authError = '';
  if (state.view === 'signup' && signupStep === 2) {
    renderMain();
  }
  showToast(data.message || `6-digit OTP emailed to ${email}`);
}

function saveState() {
  try {
    const uid = state.user && state.user.uid ? state.user.uid : '';
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        view: state.view,
        user: state.user,
        cart: uid ? {} : state.cart,
        avoidAllergens: state.avoidAllergens,
        hideFlagged: state.hideFlagged,
        selectedSlot: state.selectedSlot,
        customTime: state.customTime
      })
    );
    if (uid) {
      localStorage.setItem(
        getAccountStorageKey(uid),
        JSON.stringify({
          cart: state.cart,
          orders: (Array.isArray(state.orders) ? state.orders : []).filter(
            (o) => o && o.uid === uid
          ),
          paymentMethod: state.paymentMethod,
          upiApp: state.upiApp,
          upiId: state.upiId,
          walletTransactions: (Array.isArray(state.walletTransactions)
            ? state.walletTransactions
            : []
          ).filter((t) => t && (!t.uid || t.uid === uid))
        })
      );
    }
  } catch {
    // Ignore storage quota issues
  }
}

function formatMoney(amount) {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function formatClock(ms) {
  const date = new Date(ms);
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function generateQrSvg(seedText) {
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  const finderCell = (r, c) => {
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  let rects = '';
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      let on = false;
      if (isFinder(r, c)) {
        on = finderCell(r, c);
      } else {
        const bit = ((hash ^ (r * 31 + c * 17)) >>> ((r + c) % 16)) & 1;
        on = bit === 1 || (r === 6 && c % 2 === 0) || (c === 6 && r % 2 === 0);
      }
      if (on) {
        rects += `<rect x="${c}" y="${r}" width="1" height="1" rx="0.16" fill="#0F172A"/>`;
      }
    }
  }
  return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pickup verification QR code">${rects}</svg>`;
}

function getCartItems() {
  return Object.entries(state.cart)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => {
      const dish = DISHES.find((d) => d.id === id);
      return dish ? { ...dish, qty } : null;
    })
    .filter(Boolean);
}

function getTimingEstimate() {
  const items = getCartItems();
  const maxDishWait = items.length ? Math.max(...items.map((i) => i.waitMinutes)) : 6;
  const totalWait = maxDishWait + state.queueBufferMinutes;
  const now = Date.now();

  if (state.selectedSlot === 'custom' && state.customTime) {
    const [hours, mins] = state.customTime.split(':').map(Number);
    if (!Number.isNaN(hours) && !Number.isNaN(mins)) {
      const target = new Date();
      target.setHours(hours, mins, 0, 0);
      if (target.getTime() < now + totalWait * 60000) {
        target.setTime(now + totalWait * 60000);
      }
      const diffMins = Math.max(totalWait, Math.round((target.getTime() - now) / 60000));
      return {
        waitMinutes: totalWait,
        countdownMinutes: diffMins,
        arrivalMs: target.getTime(),
        slotLabel: `Scheduled (${formatClock(target.getTime())})`
      };
    }
  }

  const slot = PICKUP_SLOTS.find((s) => s.id === state.selectedSlot) || PICKUP_SLOTS[0];
  const offset = slot.offsetMinutes !== null ? Math.max(slot.offsetMinutes, totalWait) : totalWait;
  const arrivalMs = now + offset * 60000;

  return {
    waitMinutes: totalWait,
    countdownMinutes: offset,
    arrivalMs,
    slotLabel: slot.label
  };
}

function getDishArrivalClock(dish) {
  const estimate = getTimingEstimate();
  if (state.selectedSlot === 'asap') {
    return formatClock(Date.now() + (dish.waitMinutes + state.queueBufferMinutes) * 60000);
  }
  return formatClock(estimate.arrivalMs);
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 2800);
}

function bumpTrayButton() {
  const trayBtn = document.getElementById('tray-toggle-btn');
  if (!trayBtn) return;
  trayBtn.classList.remove('bump');
  void trayBtn.offsetWidth;
  trayBtn.classList.add('bump');
}

function isUserAuthenticated() {
  return Boolean(auth && auth.currentUser);
}

function navigate(view) {
  state.view = view;
  authError = '';
  authNotFoundId = '';
  if (view !== 'signup') {
    signupStep = 1;
    signupPending = null;
    signupOtpDelivery = '';
  }
  if (view !== 'forgot') {
    forgotStep = 1;
    forgotResetEmail = '';
    forgotResetToken = '';
  }
  shouldAnimateView = true;
  saveState();
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateCart(dishId, delta) {
  const next = (state.cart[dishId] || 0) + delta;
  if (next <= 0) {
    delete state.cart[dishId];
  } else {
    state.cart[dishId] = next;
  }
  saveState();
  renderHeader();
  if (delta > 0) bumpTrayButton();
  if (state.view === 'menu') renderMain();
  if (trayOpen) renderTray();
}

const ORDER_DEMO_READY_MS = 5 * 60 * 1000;
const ORDER_DEMO_COMPLETION_MS = 10 * 60 * 1000;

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

function getOrderStage(order, now = Date.now()) {
  if (!order) return 'preparing';
  if (order.status === 'Approved & Picked Up' || order.status === 'Completed') {
    return 'completed';
  }
  const createdMs = getOrderCreatedMs(order);
  const elapsed = createdMs > 0 ? Math.max(0, now - createdMs) : 0;
  if (elapsed >= ORDER_DEMO_COMPLETION_MS) {
    return 'completed';
  }
  if (order.status === 'Ready for Pickup' || elapsed >= ORDER_DEMO_READY_MS) {
    return 'ready';
  }
  return 'preparing';
}

function isOrderCompleted(order, now = Date.now()) {
  return getOrderStage(order, now) === 'completed';
}

function renderPasswordField({
  id,
  label,
  placeholder = '••••••••',
  minlength = '',
  marginBottom = '14px'
}) {
  return `
    <div class="field-group" style="margin-bottom: ${marginBottom};">
      <label for="${id}">${label}</label>
      <div class="password-input-wrap">
        <input
          id="${id}"
          class="text-input"
          type="password"
          ${minlength ? `minlength="${minlength}"` : ''}
          placeholder="${placeholder}"
          required
        />
        <button
          type="button"
          class="password-toggle-btn"
          data-toggle-password="${id}"
          aria-label="Show password"
          aria-pressed="false"
          title="Show password"
        >
          ${ICONS.eye}
        </button>
      </div>
    </div>
  `;
}

function renderHeader() {
  const now = Date.now();
  document.getElementById('header-time').textContent = formatClock(now);
  const estimate = getTimingEstimate();
  document.getElementById('header-wait').textContent = `~${estimate.waitMinutes} min wait`;

  const totalCount = Object.values(state.cart).reduce((sum, q) => sum + q, 0);
  document.getElementById('tray-count').textContent = String(totalCount);

  const trayBtn = document.getElementById('tray-toggle-btn');
  if (trayBtn) {
    trayBtn.classList.remove('hidden');
  }

  const orderBadge = document.getElementById('nav-order-badge');
  const pendingOrdersCount = isUserAuthenticated()
    ? getActiveUserOrders().filter((o) => !isOrderCompleted(o, now)).length
    : 0;
  if (pendingOrdersCount > 0) {
    orderBadge.textContent = String(pendingOrdersCount);
    orderBadge.classList.remove('hidden');
  } else {
    orderBadge.classList.add('hidden');
  }

  document.querySelectorAll('.nav-link').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === state.view);
  });
  updateNavGlider();

  const authBtn = document.getElementById('auth-nav-btn');
  if (state.user) {
    authBtn.textContent = `${state.user.name.split(' ')[0]} · ${formatMoney(state.user.balance)}`;
    authBtn.classList.add('btn-secondary');
    authBtn.classList.remove('btn-ghost');
  } else {
    authBtn.textContent = 'Login';
    authBtn.classList.add('btn-ghost');
    authBtn.classList.remove('btn-secondary');
  }
}

function updateNavGlider() {
  const glider = document.getElementById('nav-pill-glider');
  const activeBtn = document.querySelector('.main-nav .nav-link.active');
  if (!glider) return;
  if (!activeBtn) {
    glider.style.opacity = '0';
    return;
  }
  const applyPos = () => {
    glider.style.width = `${activeBtn.offsetWidth}px`;
    glider.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
    glider.style.opacity = '1';
  };
  applyPos();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(applyPos);
  }
}

function renderWelcomeView() {
  const featured = [DISHES[0], DISHES[1], DISHES[3]];
  const estimate = getTimingEstimate();

  return `
    <section class="welcome-layout">
      <div>
        <div class="welcome-badge">
          <span class="status-dot"></span>
          <span>Lake View · Prepaid Scheduling & QR Handover</span>
        </div>
        <h1 class="welcome-title">
          Skip the campus queue.<br />
          <span id="hero-title-rotator" class="title-rotator" aria-live="polite">
            <span class="title-slot-item gradient-text is-active">${HERO_TITLES[heroTitleIdx]}</span>
          </span>
          on schedule.
        </h1>
        <div class="welcome-ctas">
          <button class="btn btn-primary btn-lg" data-nav="menu">Explore Menu & Schedule</button>
          <button class="btn btn-secondary btn-lg" data-nav="login">
            ${state.user ? `Campus Account (${formatMoney(state.user.balance)})` : 'Student / Staff Login'}
          </button>
        </div>

        <div class="welcome-metrics">
          <div class="metric-box">
            <div class="metric-label">Avg Kitchen Wait</div>
            <div class="metric-value">${estimate.waitMinutes} mins</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Next Food Arrival</div>
            <div class="metric-value">${formatClock(estimate.arrivalMs)}</div>
          </div>
        </div>
      </div>

      <div class="welcome-showcase">
        <div class="showcase-header">
          <div>
            <p class="eyebrow">FRESH ON THE TAWA NOW</p>
            <h3>Today's Campus Favorites</h3>
          </div>
          <button class="details-link" data-nav="menu">Full menu →</button>
        </div>

        <div class="showcase-list">
          ${featured
      .map(
        (dish) => `
            <div class="showcase-dish" style="background: ${dish.gradient}" data-open-dish="${dish.id}">
              <div class="showcase-dish-left">
                <img class="showcase-thumb" src="${dish.image}" alt="${dish.name}" />
                <div>
                  <div class="showcase-dish-title">${dish.name}</div>
                  <div class="showcase-dish-meta">${dish.waitMinutes} min wait · Arrives ${getDishArrivalClock(dish)}</div>
                </div>
              </div>
              <span class="price-tag">${formatMoney(dish.price)}</span>
            </div>
          `
      )
      .join('')}
        </div>
      </div>
    </section>

    <section id="welcome-features" class="steps-strip">
      <div class="step-card">
        <div class="step-num">01 · PICK & INSPECT</div>
        <h3>Ingredients & Allergens</h3>
        <p>Every dish displays real photos, full ingredients, and clear alerts for dairy, gluten, nuts, sesame, and mustard.</p>
      </div>
      <div class="step-card">
        <div class="step-num">02 · PAY ONLINE & SCHEDULE</div>
        <h3>UPI, Card or Wallet</h3>
        <p>Pay instantly via GPay/PhonePe UPI, Card, or Campus Wallet and lock in your exact lecture-break arrival time.</p>
      </div>
      <div class="step-card">
        <div class="step-num">03 · SHOW PICKUP QR</div>
        <h3>Collect at Canteen Stall</h3>
        <p>Show your order QR pass at the canteen stall to verify your order and collect your meal.</p>
      </div>
    </section>

    <section class="welcome-details-panel" aria-label="Canteen details and quick links">
      <div class="welcome-details-grid">
        <div>
          <div class="details-brand-head">
            <div class="college-logo" style="width: 38px; height: 42px;">
              <img src="./assets/vishnu-logo.png" alt="Sri Vishnu Educational Society Logo" />
            </div>
            <strong>Canoe and Cuisine</strong>
          </div>
          <p class="details-brand-copy">
            A unified campus dining platform connecting students, faculty, and staff of Sri Vishnu Educational Society at Lake View.
          </p>
        </div>

        <div>
          <h3 class="details-col-title">Quick Links</h3>
          <ul class="details-link-list">
            <li><button type="button" class="details-action-link" data-info-modal="about">About</button></li>
            <li><button type="button" class="details-action-link" data-scroll-features="true">Features</button></li>
            <li><button type="button" class="details-action-link" data-info-modal="contact">Contact</button></li>
          </ul>
        </div>

        <div>
          <h3 class="details-col-title">Legal</h3>
          <ul class="details-link-list">
            <li><button type="button" class="details-action-link" data-info-modal="privacy">Privacy Policy</button></li>
            <li><button type="button" class="details-action-link" data-info-modal="terms">Terms & Conditions</button></li>
          </ul>
        </div>

        <div>
          <h3 class="details-col-title">Get in Touch</h3>
          <ul class="details-link-list">
            <li>
              <button type="button" class="details-action-link" data-copy-contact="example@vishnu.edu.in" title="Click to copy email">
                ${ICONS.mail}<span>example@vishnu.edu.in</span>
              </button>
            </li>
            <li>
              <button type="button" class="details-action-link" data-copy-contact="+91 xxxxx xxxxx" title="Click to copy phone">
                ${ICONS.phone}<span>+91 xxxxx xxxxx</span>
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div class="details-bottom-bar">
        <span>© 2026 Sri Vishnu Educational Society · Canoe and Cuisine, Lake View</span>
        <span>Open Daily 7:30 AM – 8:30 PM · Counter A & Express Shelf B</span>
      </div>
    </section>
  `;
}

function renderMenuView() {
  const categories = ['All', 'South Indian Breakfast', 'Rice & Mains', 'Quick Bites', 'Beverages'];
  const estimate = getTimingEstimate();
  const query = state.search.trim().toLowerCase();

  const filtered = DISHES.filter((dish) => {
    if (state.category !== 'All' && dish.category !== state.category) return false;
    if (
      query &&
      !dish.name.toLowerCase().includes(query) &&
      !dish.ingredients.some((ing) => ing.toLowerCase().includes(query))
    ) {
      return false;
    }
    const flagged = dish.allergens.some((a) => state.avoidAllergens.includes(a));
    if (state.hideFlagged && flagged) return false;
    return true;
  });

  return `
    <div class="menu-header-bar">
      <div>
        <p class="eyebrow">CANOE AND CUISINE · LAKE VIEW</p>
        <h1>Menu & Prepaid Scheduling</h1>
      </div>
      <div class="search-box">
        <input
          id="menu-search-input"
          class="search-input"
          type="search"
          placeholder="Search dosa, idli, ingredients..."
          value="${state.search.replace(/"/g, '&quot;')}"
        />
      </div>
    </div>

    <div class="schedule-banner">
      <div class="schedule-banner-left">
        <span style="font-size: 13px; font-weight: 700;">Pickup Schedule:</span>
        <select id="slot-select" class="slot-select" aria-label="Choose pickup schedule">
          ${PICKUP_SLOTS.map(
    (s) => `<option value="${s.id}" ${state.selectedSlot === s.id ? 'selected' : ''}>${s.label}</option>`
  ).join('')}
          <option value="custom" ${state.selectedSlot === 'custom' ? 'selected' : ''}>Custom Time...</option>
        </select>
        ${state.selectedSlot === 'custom'
      ? `<input id="custom-time-input" class="slot-select" type="time" value="${state.customTime}" aria-label="Custom pickup time" />`
      : ''
    }
      </div>
      <div class="arrival-summary">
        <span>Prep + Queue Wait: <strong>${estimate.waitMinutes} min</strong></span>
        <span class="arrival-pill">Food Arrives ~${formatClock(estimate.arrivalMs)}</span>
      </div>
    </div>

    <div class="menu-controls">
      <div class="controls-top">
        <div class="category-pills">
          ${categories
      .map(
        (cat) => `
            <button class="pill-btn ${state.category === cat ? 'active' : ''}" data-category="${cat}">${cat}</button>
          `
      )
      .join('')}
        </div>
      </div>

      <div class="allergen-bar">
        <span class="allergen-bar-label">Flag my allergens:</span>
        ${ALLERGENS.map(
        (allergen) => `
          <button
            class="allergen-chip ${state.avoidAllergens.includes(allergen) ? 'selected' : ''}"
            data-toggle-allergen="${allergen}"
          >
            ${allergen}
          </button>
        `
      ).join('')}
        <label class="hide-toggle">
          <input id="hide-flagged-checkbox" type="checkbox" ${state.hideFlagged ? 'checked' : ''} />
          <span>Hide flagged dishes</span>
        </label>
      </div>
    </div>

    ${filtered.length === 0
      ? `<div class="empty-state"><h3>No matching dishes</h3><p>Try clearing your search or allergen filters.</p></div>`
      : `<div class="dish-grid">
            ${filtered
        .map((dish) => {
          const qty = state.cart[dish.id] || 0;
          const matchedAllergens = dish.allergens.filter((a) => state.avoidAllergens.includes(a));
          const isFlagged = matchedAllergens.length > 0;
          return `
                  <article class="dish-card ${isFlagged ? 'allergen-flagged' : ''}" style="background: ${dish.gradient}">
                    <div>
                      <div class="dish-media" data-open-dish="${dish.id}">
                        <img src="${dish.image}" alt="${dish.name}" loading="lazy" />
                        <div class="dish-media-overlay"></div>
                        <div class="dish-media-top">
                          <span class="diet-badge">${dish.dietary[0]}</span>
                          <span class="price-tag">${formatMoney(dish.price)}</span>
                        </div>
                      </div>
                    </div>

                    <div class="dish-body-content">
                      <div>
                        <div class="dish-category-tag">${dish.category}</div>
                        <h3 class="dish-title">${dish.name}</h3>
                        <p class="dish-desc">${dish.description}</p>
                      </div>

                      <div class="dish-timing-row">
                        <span class="timing-chip">${ICONS.clock}<span>Wait: ${dish.waitMinutes} min</span></span>
                        <span class="timing-chip arrival">${ICONS.ready}<span>Arrives: ${getDishArrivalClock(dish)}</span></span>
                      </div>

                      <div class="dish-allergen-preview">
                        <div class="ingredients-line" title="${dish.ingredients.join(', ')}">
                          <strong>Ingredients:</strong> ${dish.ingredients.join(', ')}
                        </div>
                        <div class="allergen-tags">
                          ${dish.allergens.length === 0
              ? `<span class="allergen-pill safe">No Major Allergens</span>`
              : dish.allergens
                .map((a) => {
                  const danger = state.avoidAllergens.includes(a);
                  return `<span class="allergen-pill ${danger ? 'danger' : ''}">${danger ? '⚠ ' : ''}${a}</span>`;
                })
                .join('')
            }
                        </div>
                      </div>

                      <div class="dish-footer">
                        <button class="details-link" data-open-dish="${dish.id}">Ingredients & Allergens</button>
                        ${qty === 0
              ? `<button class="btn btn-primary btn-sm" data-add-dish="${dish.id}">+ Add</button>`
              : `<div class="qty-stepper">
                                <button class="qty-btn" data-dec-dish="${dish.id}" aria-label="Decrease quantity">−</button>
                                <span class="qty-val">${qty}</span>
                                <button class="qty-btn" data-inc-dish="${dish.id}" aria-label="Increase quantity">+</button>
                              </div>`
            }
                      </div>
                    </div>
                  </article>
                `;
        })
        .join('')}
          </div>`
    }
  `;
}

function renderAuthBrandSide(headline, description) {
  return `
    <div class="login-brand-side">
      <div class="login-crest-row">
        <div class="college-logo" style="width: 48px; height: 52px; background: rgba(255,255,255,0.94);">
          <img src="./assets/vishnu-logo.png" alt="Sri Vishnu Educational Society Logo" />
        </div>
        <div>
          <div style="font-size: 10px; letter-spacing: 0.12em; color: #fed7aa; font-weight: 700;">SRI VISHNU EDUCATIONAL SOCIETY</div>
          <div style="font-size: 17px; font-weight: 700;">Canoe and Cuisine · Lake View</div>
        </div>
      </div>

      <div>
        <h2>${headline}</h2>
        <p>${description}</p>
      </div>

      <ul class="login-perks">
        <li>✓ Instant UPI, Card & Campus Wallet checkout</li>
        <li>✓ Live South Indian kitchen wait & arrival times</li>
        <li>✓ QR code pickup verification at the counter</li>
      </ul>
    </div>
  `;
}

function renderLoginView() {
  if (state.user) {
    const quickAmounts = [100, 250, 500, 1000];
    const recentTxns = (Array.isArray(state.walletTransactions) ? state.walletTransactions : [])
      .filter((t) => t && (!t.uid || t.uid === state.user.uid))
      .slice(0, 5);
    return `
      <div class="account-card">
        <div class="account-top">
          <div>
            <p class="eyebrow">VERIFIED CAMPUS PROFILE</p>
            <h1>${state.user.name}</h1>
            <p class="form-sub" style="margin-bottom: 0;">${state.user.role} · ID: ${state.user.campusId} · ${state.user.email}</p>
          </div>
          <button id="logout-btn" class="btn btn-secondary">Sign Out</button>
        </div>

        <div class="wallet-box wallet-topup-card" id="wallet-topup-section">
          <div class="wallet-topup-head">
            <div>
              <div class="metric-label">Prepaid Campus Dining Wallet</div>
              <div class="wallet-balance">${formatMoney(state.user.balance)}</div>
            </div>
            <button class="btn btn-secondary" data-nav="menu">Order Food</button>
          </div>

          <div class="wallet-topup-controls">
            <div class="wallet-topup-label">Add Money via ZuelPay UPI or Card</div>
            <div class="wallet-quick-chips">
              ${quickAmounts
        .map(
          (amt) => `
                  <button type="button" class="wallet-chip ${Number(walletTopUpAmount) === amt ? 'active' : ''}" data-wallet-chip="${amt}">
                    +₹${amt}
                  </button>
                `
        )
        .join('')}
            </div>

            <div class="wallet-custom-row">
              <div class="wallet-rupee-input-wrap">
                <span class="wallet-rupee-prefix">₹</span>
                <input
                  id="wallet-topup-amount-input"
                  class="text-input wallet-rupee-input"
                  type="number"
                  min="10"
                  max="10000"
                  step="1"
                  value="${walletTopUpAmount}"
                  placeholder="Enter amount (₹10–₹10,000)"
                />
              </div>
              <button
                id="wallet-proceed-pay-btn"
                type="button"
                class="btn btn-primary"
                ${isToppingUp ? 'disabled' : ''}
              >
                ${isToppingUp ? 'Opening ZuelPay...' : `Proceed to Pay ${formatMoney(Number(walletTopUpAmount) || 0)}`}
              </button>
            </div>
            ${walletTopUpError ? `<div class="auth-alert error" style="margin: 8px 0 0;"><span>${walletTopUpError}</span></div>` : ''}
          </div>
        </div>

        ${recentTxns.length > 0
        ? `
              <div class="wallet-history-panel">
                <div class="wallet-history-title">Wallet History</div>
                <div class="wallet-history-list">
                  ${recentTxns
          .map(
            (tx) => `
                        <div class="wallet-history-row">
                          <div>
                            <strong>${tx.description || 'Campus Wallet Top-Up'}</strong>
                            <div class="wallet-history-meta">${tx.paymentMethod || 'ZuelPay'} · Ref: ${tx.referenceId || tx.id} · ${formatClock(tx.timestampMs || Date.now())}</div>
                          </div>
                          <span class="wallet-credit-amt">+${formatMoney(tx.amount)}</span>
                        </div>
                      `
          )
          .join('')}
                </div>
              </div>
            `
        : ''
      }
      </div>
    `;
  }

  return `
    <section class="login-wrapper">
      ${renderAuthBrandSide(
    'Prepaid meals, synced with your class schedule.',
    'Sign in with your Sri Vishnu campus ID to pay via UPI, Card, or Campus Wallet and show your pickup QR at the stall.'
  )}

      <div class="login-form-side">
        <p class="eyebrow">CAMPUS SSO</p>
        <h1>Sign in to Canteen</h1>
        <p class="form-sub">Sign in with your registered @vishnu.edu.in campus email and password.</p>

        ${authError
      ? `<div class="auth-alert error">
                <span>${authError}</span>
                ${authNotFoundId
        ? `<button type="button" class="auth-link" style="text-align: left;" data-signup-prefill="${authNotFoundId.replace(/"/g, '&quot;')}">First-time user? Set password for ${authNotFoundId} →</button>`
        : ''
      }
              </div>`
      : ''
    }

        <form id="login-form">
          <div class="field-group">
            <label for="login-email">Campus Email (@vishnu.edu.in)</label>
            <input
              id="login-email"
              class="text-input"
              type="email"
              pattern="[a-zA-Z0-9._%+-]+@vishnu\.edu\.in"
              title="Use your @vishnu.edu.in campus email address"
              placeholder="name@vishnu.edu.in"
              required
            />
          </div>
          ${renderPasswordField({
    id: 'login-password',
    label: 'Password',
    placeholder: '••••••••',
    marginBottom: '8px'
  })}
          <div class="auth-inline-row" style="justify-content: flex-end;">
            <button type="button" class="auth-link" data-nav="forgot">Forgot password?</button>
          </div>
          <button type="submit" class="btn btn-primary btn-lg" style="width: 100%;" ${isAuthSubmitting ? 'disabled' : ''}>
            ${isAuthSubmitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div class="auth-switch-bar">
          <span>First time at Canoe and Cuisine?</span>
          <button type="button" class="auth-link" data-nav="signup">Sign up with College ID</button>
        </div>
      </div>
    </section>
    <p class="login-help-note">
      Having trouble signing in?
      <button type="button" class="login-help-link" data-info-modal="contact">Contact your college administrator.</button>
    </p>
  `;
}

function renderSignupView() {
  const defaultId = (signupPending && signupPending.campusId) || signupPrefillId;
  const defaultName = (signupPending && signupPending.name) || '';
  const defaultEmail = (signupPending && signupPending.email) || '';

  return `
    <section class="login-wrapper">
      ${renderAuthBrandSide(
    'First-time setup with your College ID.',
    'Verify your Sri Vishnu roll number or faculty ID via OTP and set your own password for prepaid orders.'
  )}

      <div class="login-form-side">
        <p class="eyebrow">FIRST-TIME REGISTRATION</p>
        <h1>Sign up with College ID</h1>
        <p class="form-sub">
          ${signupStep === 1
      ? 'Step 1 of 2: Enter your College ID, set a password, and request your verification OTP.'
      : 'Step 2 of 2: Enter the 6-digit OTP sent to your campus email to activate your Campus Canteen account.'
    }
        </p>

        ${authError ? `<div class="auth-alert error"><span>${authError}</span></div>` : ''}

        ${signupStep === 1
      ? `
              <form id="signup-form">
                <div class="field-group">
                  <label>Campus Role</label>
                  <div class="role-toggle">
                    <button type="button" class="role-pill ${signupRole === 'Student' ? 'active' : ''}" data-signup-role="Student">Student</button>
                    <button type="button" class="role-pill ${signupRole === 'Faculty' ? 'active' : ''}" data-signup-role="Faculty">Faculty</button>
                  </div>
                </div>

                <div class="field-group">
                  <label for="signup-college-id">College ID / Roll Number</label>
                  <input
                    id="signup-college-id"
                    class="text-input"
                    type="text"
                    placeholder="e.g. 24B01A0512"
                    value="${defaultId.replace(/"/g, '&quot;')}"
                    required
                  />
                </div>

                <div class="field-group">
                  <label for="signup-name">Full Name</label>
                  <input id="signup-name" class="text-input" type="text" placeholder="e.g. Sneha Reddy" value="${defaultName.replace(/"/g, '&quot;')}" required />
                </div>

                <div class="field-group">
                  <label for="signup-email">Campus Email (@vishnu.edu.in only)</label>
                  <input
                    id="signup-email"
                    class="text-input"
                    type="email"
                    pattern="[a-zA-Z0-9._%+-]+@vishnu\.edu\.in"
                    title="Only @vishnu.edu.in campus email addresses are allowed"
                    placeholder="sneha.reddy@vishnu.edu.in"
                    value="${defaultEmail.replace(/"/g, '&quot;')}"
                    required
                  />
                </div>

                <div class="card-grid-2" style="margin-bottom: 8px;">
                  ${renderPasswordField({
    id: 'signup-password',
    label: 'Set Password',
    minlength: '8',
    placeholder: 'Min 8 chars, A-z, 0-9, !@#$',
    marginBottom: '0'
  })}
                  ${renderPasswordField({
    id: 'signup-confirm',
    label: 'Confirm Password',
    minlength: '8',
    placeholder: 'Re-enter password',
    marginBottom: '0'
  })}
                </div>
                <p style="font-size: 12px; color: var(--ink-muted); margin: 0 0 14px;">
                  Use at least 8 characters with uppercase, lowercase, a number, and a special character.
                </p>

                <button type="submit" class="btn btn-primary btn-lg" style="width: 100%;">Send Verification OTP</button>
              </form>
            `
      : `
              ${signupOtpDelivery === 'error'
        ? ''
        : `
                    <div class="auth-alert info">
                      <span>
                        ${signupOtpDelivery === 'sending'
          ? `Sending 6-digit verification OTP to <strong>${signupPending.email}</strong>...`
          : `Verification OTP emailed to <strong>${signupPending.email}</strong> (ID: <strong>${signupPending.campusId}</strong>)`
        }
                      </span>
                      <span>Check your inbox for the 6-digit verification code.</span>
                    </div>
                  `
      }

              <form id="signup-otp-form">
                <div class="field-group">
                  <label for="signup-otp-input">6-Digit Verification OTP</label>
                  <input id="signup-otp-input" class="text-input" type="text" maxlength="6" placeholder="Enter 6-digit OTP" required />
                </div>

                <div class="auth-inline-row">
                  <span>Verifying first-time College ID</span>
                  <button type="button" id="signup-resend-btn" class="auth-link" ${signupOtpDelivery === 'sending' ? 'disabled' : ''}>${signupOtpDelivery === 'sending' ? 'Sending...' : 'Resend OTP'}</button>
                </div>

                <div class="auth-action-row">
                  <button type="button" id="signup-back-btn" class="btn btn-secondary" ${isAuthSubmitting ? 'disabled' : ''}>Edit Details</button>
                  <button type="submit" class="btn btn-primary btn-lg auth-primary-btn" ${isAuthSubmitting ? 'disabled' : ''}>${isAuthSubmitting ? 'Creating Account...' : 'Verify OTP & Activate'}</button>
                </div>
              </form>
            `
    }

        <div class="auth-switch-bar">
          <span>Already have a password?</span>
          <button type="button" class="auth-link" data-nav="login">Back to Sign In</button>
        </div>
      </div>
    </section>
  `;
}

function renderForgotView() {
  return `
    <section class="login-wrapper">
      ${renderAuthBrandSide(
    'Reset your campus dining password.',
    'Receive a Campus Canteen password reset link (valid for 5 minutes) in your registered campus email.'
  )}

      <div class="login-form-side">
        <p class="eyebrow">ACCOUNT RECOVERY</p>
        <h1>Forgot Password</h1>
        <p class="form-sub">
          ${forgotStep === 1
      ? 'Enter your registered @vishnu.edu.in email to receive a password reset link (expires in 5 minutes).'
      : forgotStep === 2
        ? 'A Campus Canteen password reset link has been sent to your registered email address.'
        : `Set a strong new Campus Canteen password for <strong>${forgotResetEmail}</strong>.`
    }
        </p>

        ${authError ? `<div class="auth-alert error"><span>${authError}</span></div>` : ''}

        ${forgotStep === 1
      ? `
              <form id="forgot-request-form">
                <div class="field-group">
                  <label for="forgot-identifier">Campus Email (@vishnu.edu.in)</label>
                  <input
                    id="forgot-identifier"
                    class="text-input"
                    type="email"
                    pattern="[a-zA-Z0-9._%+-]+@vishnu\.edu\.in"
                    title="Use your @vishnu.edu.in campus email address"
                    placeholder="name@vishnu.edu.in"
                    required
                  />
                </div>
                <button type="submit" class="btn btn-primary btn-lg" style="width: 100%;" ${isAuthSubmitting ? 'disabled' : ''}>
                  ${isAuthSubmitting ? 'Sending Reset Link...' : 'Send Reset Link'}
                </button>
              </form>
            `
      : forgotStep === 2
        ? `
              <div class="auth-alert info">
                <span>
                  Campus Canteen password reset email sent to <strong>${forgotResetEmail}</strong>
                </span>
                <span>Open the link in your inbox (or spam folder) within <strong>5 minutes</strong> to set a new password.</span>
              </div>

              <div class="auth-action-row">
                <button type="button" id="forgot-resend-btn" class="btn btn-secondary">Try Another Email</button>
                <button type="button" class="btn btn-primary btn-lg auth-primary-btn" data-nav="login">Back to Sign In</button>
              </div>
            `
        : `
              <form id="forgot-reset-form">
                ${renderPasswordField({
    id: 'forgot-new-password',
    label: 'New Password',
    minlength: '8',
    placeholder: 'Min 8 chars, A-z, 0-9, !@#$',
    marginBottom: '14px'
  })}
                ${renderPasswordField({
    id: 'forgot-confirm-password',
    label: 'Confirm New Password',
    minlength: '8',
    placeholder: 'Re-enter new password',
    marginBottom: '8px'
  })}
                <p style="font-size: 12px; color: var(--ink-muted); margin: 0 0 14px;">
                  Use at least 8 characters with uppercase, lowercase, a number, and a special character.
                </p>
                <div class="auth-action-row">
                  <button type="button" id="forgot-resend-btn" class="btn btn-secondary" ${isAuthSubmitting ? 'disabled' : ''}>Request New Link</button>
                  <button type="submit" class="btn btn-primary btn-lg auth-primary-btn" ${isAuthSubmitting ? 'disabled' : ''}>
                    ${isAuthSubmitting ? 'Updating Password...' : 'Update Password'}
                  </button>
                </div>
              </form>
            `
    }

        <div class="auth-switch-bar">
          <button type="button" class="auth-link" data-nav="login">← Back to Sign In</button>
          <button type="button" class="auth-link" data-nav="signup">First-time Sign Up</button>
        </div>
      </div>
    </section>
  `;
}

function renderOrdersView() {
  const now = Date.now();
  const isSignedIn = Boolean(state.user && (!isFirebaseConfigured() || isUserAuthenticated()));

  if (!isSignedIn) {
    return `
      <div class="menu-header-bar">
        <div>
          <p class="eyebrow">ORDER PASS · SHOW AT STALL</p>
          <h1>My Orders &amp; Pickup QR</h1>
        </div>
        <button class="btn btn-primary" data-nav="menu">Browse Menu</button>
      </div>

      <div class="empty-state">
        <h3>Sign in to view your orders</h3>
        <p>Log in with your @vishnu.edu.in campus account to view prepaid orders and show your pickup QR code at the stall.</p>
        <div class="auth-action-row" style="max-width: 360px; margin: 16px auto 0;">
          <button type="button" class="btn btn-secondary" data-nav="signup">Sign Up</button>
          <button type="button" class="btn btn-primary auth-primary-btn" data-nav="login">Sign In</button>
        </div>
      </div>
    `;
  }

  const userOrders = getActiveUserOrders();

  return `
    <div class="menu-header-bar">
      <div>
        <p class="eyebrow">ORDER PASS · SHOW AT STALL</p>
        <h1>My Orders &amp; Pickup QR</h1>
      </div>
      <button class="btn btn-primary" data-nav="menu">+ New Prepaid Order</button>
    </div>

    ${userOrders.length === 0
      ? `<div class="empty-state"><h3>No active prepaid orders</h3><p>Schedule a dish from the menu to pay online and track food arrival here.</p></div>`
      : `<div class="orders-grid">
            ${userOrders
        .map((order) => {
          const stage = getOrderStage(order, now);
          const isCompleted = stage === 'completed';
          const isReady = stage === 'ready';
          const createdMs = getOrderCreatedMs(order) || now;
          const readyAtMs = order.readyAt || (createdMs + ORDER_DEMO_READY_MS);
          const completedAtMs = order.approvedAt || (createdMs + ORDER_DEMO_COMPLETION_MS);

          let statusLabel = 'Paid ✓';
          let statusClass = 'paid';
          if (isCompleted) {
            statusLabel = 'Completed ✓';
            statusClass = 'approved';
          } else if (isReady) {
            statusLabel = 'Order is Ready';
            statusClass = 'ready';
          } else if (order.status !== 'Paid') {
            statusLabel = order.status;
          }

          const timelineSteps = [
            {
              title: 'Order Confirmed',
              time: formatClock(createdMs),
              state: 'done'
            },
            {
              title: 'Being Prepared',
              time: stage === 'preparing' ? 'In progress' : formatClock(createdMs),
              state: stage === 'preparing' ? 'active' : 'done'
            },
            {
              title: 'Order Ready',
              time: isReady || isCompleted ? formatClock(readyAtMs) : 'Up next',
              state: isCompleted ? 'done' : isReady ? 'active' : 'pending'
            },
            {
              title: 'Picked Up',
              time: isCompleted ? formatClock(completedAtMs) : 'At stall',
              state: isCompleted ? 'done' : 'pending'
            }
          ];

          return `
                  <article class="order-card">
                    <div class="order-card-head">
                      <div>
                        <div class="order-code">Token #${order.id}</div>
                        <div style="font-size: 12px; color: var(--ink-muted);">${order.slotLabel} · ${order.counter}</div>
                      </div>
                      <span class="status-pill ${statusClass}">${statusLabel}</span>
                    </div>

                    <div class="order-timing-grid">
                      <div>
                        <span>Order Status</span>
                        <strong>${isCompleted ? 'Completed' : isReady ? 'Ready for Pickup' : 'Being Prepared'}</strong>
                      </div>
                      <div>
                        <span>Pickup Counter</span>
                        <strong>${order.counter}</strong>
                      </div>
                      <div>
                        <span>Paid Online</span>
                        <strong>${formatMoney(order.total)}</strong>
                      </div>
                    </div>

                    <div class="order-timeline" aria-label="Order tracking timeline">
                      ${timelineSteps
              .map(
                (step) => `
                          <div class="timeline-step is-${step.state}">
                            <div class="timeline-dot" aria-hidden="true">${step.state === 'done' ? ICONS.check : ''}</div>
                            <div class="timeline-copy">
                              <div class="timeline-title">${step.title}</div>
                              <div class="timeline-time">${step.time}</div>
                            </div>
                          </div>
                        `
              )
              .join('')}
                    </div>

                    <ul class="order-items-list">
                      ${order.items
              .map((item) => `<li>${item.qty}× ${item.name} — ${formatMoney(item.price * item.qty)}</li>`)
              .join('')}
                    </ul>

                    <div class="payment-meta-line">
                      Paid via ${order.paymentMethod || 'ZuelPay'} · Ref: ${order.transactionId || 'PAY-704120'}
                    </div>

                    ${isCompleted
              ? `
                          <div class="order-qr-bar">
                            <div>
                              <strong style="font-size: 13px; color: #047857;">Order Completed</strong>
                              <div style="font-size: 12px; color: var(--ink-secondary);">
                                Picked up at ${order.counter} · ${formatClock(completedAtMs)}
                              </div>
                            </div>
                            <span class="status-pill approved">Completed ✓</span>
                          </div>
                        `
              : isReady
                ? `
                          <div class="order-qr-bar">
                            <div class="mini-qr-box">
                              ${generateQrSvg(`VISHNU:${order.id}:${order.counter}`)}
                            </div>
                            <div style="flex: 1;">
                              <div style="font-size: 13px; font-weight: 700; color: var(--ink);">
                                Order is ready! Show this QR at the stall
                              </div>
                              <div style="font-size: 12px; color: var(--ink-secondary); margin-bottom: 8px;">
                                Present this order QR code to the stall staff at ${order.counter} to collect your order.
                              </div>
                              <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                                <button class="btn btn-primary btn-sm" data-open-qr="${order.id}">
                                  ${ICONS.qr}<span>Show Pickup QR</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        `
                : `
                          <div class="order-qr-bar order-preparing-bar">
                            <div>
                              <strong style="font-size: 13px; color: var(--ink);">Order Confirmed · Being Prepared</strong>
                              <div style="font-size: 12px; color: var(--ink-secondary);">
                                Your order is being prepared. Your stall pickup QR code will appear here once the order is ready.
                              </div>
                            </div>
                            <span class="status-pill preparing">Preparing</span>
                          </div>
                        `
            }
                  </article>
                `;
        })
        .join('')}
          </div>`
    }
  `;
}

function stopHeroTitleRotator() {
  if (heroRotatorTimer) {
    clearInterval(heroRotatorTimer);
    heroRotatorTimer = null;
  }
}

function startHeroTitleRotator() {
  stopHeroTitleRotator();
  heroRotatorTimer = setInterval(() => {
    if (document.hidden || state.view !== 'welcome') return;
    const container = document.getElementById('hero-title-rotator');
    if (!container) return;

    const currentEl = container.querySelector('.is-active, .is-entering');
    if (currentEl) {
      currentEl.classList.remove('is-active', 'is-entering');
      currentEl.classList.add('is-exiting');
      setTimeout(() => {
        if (currentEl.parentNode === container) {
          currentEl.remove();
        }
      }, 600);
    }

    heroTitleIdx = (heroTitleIdx + 1) % HERO_TITLES.length;
    const nextEl = document.createElement('span');
    nextEl.className = 'title-slot-item gradient-text is-entering';
    nextEl.textContent = HERO_TITLES[heroTitleIdx];
    container.appendChild(nextEl);

    setTimeout(() => {
      nextEl.classList.remove('is-entering');
      nextEl.classList.add('is-active');
    }, 580);
  }, 2400);
}

function renderMain() {
  stopHeroTitleRotator();
  const main = document.getElementById('main-content');
  if (state.view === 'welcome') {
    main.innerHTML = renderWelcomeView();
    startHeroTitleRotator();
  } else if (state.view === 'menu') {
    main.innerHTML = renderMenuView();
  } else if (state.view === 'login') {
    main.innerHTML = renderLoginView();
  } else if (state.view === 'signup') {
    main.innerHTML = renderSignupView();
  } else if (state.view === 'forgot') {
    main.innerHTML = renderForgotView();
  } else if (state.view === 'orders') {
    if (!isUserAuthenticated()) {
      state.view = 'login';
      saveState();
      renderHeader();
      showToast('Please log in to view your orders');
      main.innerHTML = renderLoginView();
    } else {
      main.innerHTML = renderOrdersView();
    }
  }

  if (shouldAnimateView) {
    shouldAnimateView = false;
    const animated = main.querySelectorAll(
      '.welcome-badge, .welcome-title, .welcome-ctas, .welcome-metrics, .welcome-showcase, .step-card, .welcome-details-panel, .menu-header-bar, .schedule-banner, .menu-controls, .dish-card, .order-card, .login-wrapper, .account-card'
    );
    animated.forEach((el, idx) => {
      el.style.setProperty('--stagger', String(Math.min(idx, 10)));
    });
    main.classList.remove('view-entering');
    void main.offsetWidth;
    main.classList.add('view-entering');
  } else {
    main.classList.remove('view-entering');
  }
}

function renderTray() {
  const body = document.getElementById('tray-body');
  const items = getCartItems();
  const estimate = getTimingEstimate();

  if (items.length === 0) {
    body.innerHTML = `
      <div class="empty-state">
        <h3>Your tray is empty</h3>
        <p>Add South Indian classics or campus snacks to schedule an online prepaid pickup.</p>
        <button class="btn btn-primary" data-nav="menu" id="tray-browse-btn">Browse Menu</button>
      </div>
    `;
    return;
  }

  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const isLoggedIn = Boolean(state.user && (!isFirebaseConfigured() || isUserAuthenticated()));
  const activePayMethod = state.paymentMethod === 'wallet' ? 'wallet' : 'zuelpay';
  const insufficientWallet = activePayMethod === 'wallet' && isLoggedIn && state.user.balance < subtotal;

  let paymentPanelHtml = '';
  if (activePayMethod === 'wallet') {
    paymentPanelHtml = `
      <div class="pay-panel">
        <div class="summary-row">
          <span>Campus Wallet Balance</span>
          <strong>${isLoggedIn ? formatMoney(state.user.balance) : 'Sign in required'}</strong>
        </div>
        ${isLoggedIn
        ? `<button id="drawer-topup-btn" type="button" class="btn btn-secondary btn-sm">Add Money to Wallet</button>`
        : ''
      }
      </div>
    `;
  } else {
    paymentPanelHtml = `
      <div class="pay-panel">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <span style="font-size: 12px; font-weight: 700;">ZuelPay Payment Gateway</span>
          <span class="status-pill scheduled" style="padding: 2px 8px; font-size: 10px;">UPI · Card</span>
        </div>
        <div style="font-size: 12px; color: var(--ink-secondary); line-height: 1.45;">
          Continue to open our ZuelPay checkout gateway to pay securely via UPI QR, UPI ID, or Debit/Credit Card.
        </div>
      </div>
    `;
  }

  body.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 10px;">
      ${items
      .map(
        (item) => `
        <div class="tray-item">
          <div class="tray-item-left">
            <img class="tray-item-thumb" src="${item.image}" alt="${item.name}" />
            <div>
              <div style="font-weight: 600; font-size: 14px;">${item.name}</div>
              <div style="font-size: 12px; color: var(--ink-muted);">
                ${formatMoney(item.price)} · ${item.waitMinutes} min wait
              </div>
            </div>
          </div>
          <div class="qty-stepper">
            <button class="qty-btn" data-dec-dish="${item.id}">−</button>
            <span class="qty-val">${item.qty}</span>
            <button class="qty-btn" data-inc-dish="${item.id}">+</button>
          </div>
        </div>
      `
      )
      .join('')}
    </div>

    <div class="field-group" style="margin-bottom: 0;">
      <label for="drawer-slot-select">Pickup Window</label>
      <select id="drawer-slot-select" class="text-input">
        ${PICKUP_SLOTS.map(
        (s) => `<option value="${s.id}" ${state.selectedSlot === s.id ? 'selected' : ''}>${s.label}</option>`
      ).join('')}
        <option value="custom" ${state.selectedSlot === 'custom' ? 'selected' : ''}>Custom Time</option>
      </select>
    </div>

    <div class="summary-box">
      <div class="summary-row">
        <span>Kitchen & Queue Wait</span>
        <strong>${estimate.waitMinutes} mins</strong>
      </div>
      <div class="summary-row">
        <span>Estimated Food Arrival</span>
        <strong style="color: var(--emerald);">${formatClock(estimate.arrivalMs)}</strong>
      </div>
      <div class="summary-row">
        <span>Canteen Packaging Fee</span>
        <strong style="color: var(--emerald);">₹0 (Free)</strong>
      </div>
      <div class="summary-row summary-total">
        <span>Online Payable Total</span>
        <span>${formatMoney(subtotal)}</span>
      </div>
    </div>

    <div class="field-group" style="margin-bottom: 0;">
      <label>Payment Method</label>
      <div class="payment-methods">
        <button type="button" class="pay-tab ${activePayMethod === 'zuelpay' ? 'active' : ''}" data-pay-method="zuelpay">ZuelPay</button>
        <button type="button" class="pay-tab ${activePayMethod === 'wallet' ? 'active' : ''}" data-pay-method="wallet">Wallet</button>
      </div>
    </div>

    ${paymentPanelHtml}

    ${isLoggedIn
      ? `
          <button id="place-prepaid-order-btn" class="btn btn-primary btn-lg" ${insufficientWallet || isProcessingPayment ? 'disabled' : ''}>
            ${isProcessingPayment
        ? activePayMethod === 'wallet'
          ? 'Processing Campus Wallet...'
          : 'Opening ZuelPay Gateway...'
        : insufficientWallet
          ? 'Top Up Wallet or Use ZuelPay'
          : activePayMethod === 'wallet'
            ? `Pay ${formatMoney(subtotal)} via Wallet`
            : `Continue to Pay ${formatMoney(subtotal)}`
      }
          </button>
        `
      : `
          <button id="drawer-login-btn" class="btn btn-primary btn-lg">Sign In to Pay & Schedule</button>
        `
    }
  `;
}

function openDishModal(dishId) {
  const dish = DISHES.find((d) => d.id === dishId);
  if (!dish) return;
  activeDishModalId = dishId;

  const backdrop = document.getElementById('dish-modal-backdrop');
  const content = document.getElementById('dish-modal-content');
  const qty = state.cart[dish.id] || 0;

  content.innerHTML = `
    <div class="modal-hero" style="background: ${dish.gradient}">
      <div style="display: flex; justify-content: space-between; align-items: flex-start;">
        <span class="dish-category-tag">${dish.category} · ${dish.dietary.join(' · ')}</span>
        <button id="close-dish-modal-btn" class="icon-btn" aria-label="Close dish details">✕</button>
      </div>
      <h2 id="modal-dish-title" style="font-size: 23px; margin: 6px 0 4px;">${dish.name}</h2>
      <p style="margin: 0; font-size: 13px; color: var(--ink-secondary);">${dish.description}</p>
      <img class="modal-dish-photo" src="${dish.image}" alt="${dish.name}" />
      <div class="dish-timing-row">
        <span class="timing-chip"><strong>${formatMoney(dish.price)}</strong></span>
        <span class="timing-chip">${ICONS.clock}<span>Wait: ${dish.waitMinutes} mins</span></span>
        <span class="timing-chip arrival">${ICONS.ready}<span>Food Arrives: ${getDishArrivalClock(dish)}</span></span>
      </div>
    </div>

    <div class="modal-body">
      <div class="info-block">
        <h4>Ingredients Used</h4>
        <div class="ingredient-list">
          ${dish.ingredients.map((ing) => `<span class="ingredient-chip">${ing}</span>`).join('')}
        </div>
      </div>

      <div class="info-block">
        <h4>Allergic Substances</h4>
        <div class="allergen-tags">
          ${dish.allergens.length === 0
      ? `<span class="allergen-pill safe">Free of major allergens</span>`
      : dish.allergens
        .map((a) => {
          const flagged = state.avoidAllergens.includes(a);
          return `<span class="allergen-pill ${flagged ? 'danger' : ''}">${flagged ? '⚠ Flagged: ' : 'Contains '}${a}</span>`;
        })
        .join('')
    }
        </div>
      </div>

      <div style="display: flex; justify-content: flex-end; gap: 10px; padding-top: 4px;">
        <button id="modal-add-btn" class="btn btn-primary">
          ${qty > 0 ? `Add Another (${qty} in tray)` : `Add to Prepaid Tray · ${formatMoney(dish.price)}`}
        </button>
      </div>
    </div>
  `;

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
}

function closeDishModal() {
  activeDishModalId = null;
  const backdrop = document.getElementById('dish-modal-backdrop');
  backdrop.classList.remove('is-open');
  backdrop.setAttribute('aria-hidden', 'true');
}

function openInfoModal(topic) {
  activeInfoTopic = topic;
  const backdrop = document.getElementById('info-modal-backdrop');
  const content = document.getElementById('info-modal-content');
  const estimate = getTimingEstimate();

  if (topic === 'about') {
    content.innerHTML = `
      <div style="padding: 24px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px;">
          <div>
            <p class="eyebrow">ABOUT CANOE AND CUISINE</p>
            <h2 id="info-modal-title" style="font-size: 22px;">Sri Vishnu Educational Society · Lake View</h2>
          </div>
          <button id="close-info-modal-btn" class="icon-btn" aria-label="Close modal">✕</button>
        </div>
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div class="info-modal-section">
            <strong>Built for Zero-Queue Campus Dining</strong>
            <span>Canoe and Cuisine powers Lake View's campus kitchen with prepaid break-slot scheduling, full ingredient & allergen disclosure, and instant counter QR pickup verification.</span>
          </div>
          <div class="info-modal-section">
            <strong>Live Kitchen & Counters</strong>
            <span>Operating Hours: 7:30 AM – 8:30 PM · Current Avg Wait: ${estimate.waitMinutes} mins · Pickup at Counter A & Express Shelf B (Lake View).</span>
          </div>
          <div style="display: flex; justify-content: flex-end; gap: 10px; padding-top: 6px;">
            <button type="button" id="info-go-menu-btn" class="btn btn-primary">Explore Menu & Schedule</button>
          </div>
        </div>
      </div>
    `;
  } else if (topic === 'privacy') {
    content.innerHTML = `
      <div style="padding: 24px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px;">
          <div>
            <p class="eyebrow">LEGAL & DATA SAFETY</p>
            <h2 id="info-modal-title" style="font-size: 22px;">Privacy Policy</h2>
          </div>
          <button id="close-info-modal-btn" class="icon-btn" aria-label="Close modal">✕</button>
        </div>
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div class="info-modal-section">
            <strong>1. Campus Identity & Verification</strong>
            <span>Your College ID, @vishnu.edu.in email, and OTP verification are used solely to authenticate Sri Vishnu students and faculty for prepaid canteen orders.</span>
          </div>
          <div class="info-modal-section">
            <strong>2. Orders, Allergens & Payments</strong>
            <span>Saved allergen preferences, scheduled pickup slots, and UPI/Card transaction references are stored locally for active order tracking and counter QR handover approval.</span>
          </div>
          <div class="info-modal-section">
            <strong>3. Contact & Data Requests</strong>
            <span>Questions regarding your dining account can be sent to example@vishnu.edu.in or +91 xxxxx xxxxx.</span>
          </div>
        </div>
      </div>
    `;
  } else if (topic === 'terms') {
    content.innerHTML = `
      <div style="padding: 24px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px;">
          <div>
            <p class="eyebrow">CAMPUS DINING GUIDELINES</p>
            <h2 id="info-modal-title" style="font-size: 22px;">Terms & Conditions</h2>
          </div>
          <button id="close-info-modal-btn" class="icon-btn" aria-label="Close modal">✕</button>
        </div>
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div class="info-modal-section">
            <strong>1. Prepaid Scheduling</strong>
            <span>Orders are prepared fresh to align with your chosen ASAP or lecture-break pickup slot at Canoe and Cuisine, Lake View.</span>
          </div>
          <div class="info-modal-section">
            <strong>2. Stall QR Pickup Pass</strong>
            <span>When collecting your meal at Counter A or Express Shelf B, show your order QR pass from the Orders tab to the canteen staff at the stall.</span>
          </div>
          <div class="info-modal-section">
            <strong>3. Allergen Responsibility</strong>
            <span>All major allergens (Dairy, Gluten, Tree Nuts, Sesame, Mustard) are listed per dish; please review dish ingredients before checkout.</span>
          </div>
        </div>
      </div>
    `;
  } else if (topic === 'contact') {
    const preName = state.user ? state.user.name : '';
    const preEmail = state.user ? state.user.email : '';
    content.innerHTML = `
      <div style="padding: 24px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px;">
          <div>
            <p class="eyebrow">GET IN TOUCH · LAKE VIEW</p>
            <h2 id="info-modal-title" style="font-size: 22px;">Contact Canteen Support</h2>
          </div>
          <button id="close-info-modal-btn" class="icon-btn" aria-label="Close modal">✕</button>
        </div>

        ${contactTicketId
        ? `
              <div class="auth-alert info">
                <strong>Inquiry Submitted (${contactTicketId})</strong>
                <span>Our Lake View canteen desk will follow up via email or at Counter A shortly.</span>
              </div>
            `
        : ''
      }

        <form id="contact-inquiry-form">
          <div class="card-grid-2" style="margin-bottom: 12px;">
            <div class="field-group" style="margin-bottom: 0;">
              <label for="contact-name">Your Name</label>
              <input id="contact-name" class="text-input" type="text" value="${preName.replace(/"/g, '&quot;')}" placeholder="Your full name" required />
            </div>
            <div class="field-group" style="margin-bottom: 0;">
              <label for="contact-email">Campus Email / ID</label>
              <input id="contact-email" class="text-input" type="text" value="${preEmail.replace(/"/g, '&quot;')}" placeholder="name@vishnu.edu.in" required />
            </div>
          </div>

          <div class="field-group">
            <label for="contact-topic">Topic</label>
            <select id="contact-topic" class="text-input">
              <option>Order & Pickup Support</option>
              <option>Allergen & Ingredients Query</option>
              <option>UPI / Wallet Refund Help</option>
              <option>Bulk Event / Department Order</option>
            </select>
          </div>

          <div class="field-group">
            <label for="contact-message">Message</label>
            <textarea id="contact-message" class="text-input" rows="3" placeholder="Share your order token or question..." required></textarea>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
            <span style="font-size: 12px; color: var(--ink-muted);">Direct: example@vishnu.edu.in · +91 xxxxx xxxxx</span>
            <button type="submit" class="btn btn-primary">Send Message</button>
          </div>
        </form>
      </div>
    `;
  }

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
}

function closeInfoModal() {
  activeInfoTopic = null;
  contactTicketId = '';
  const backdrop = document.getElementById('info-modal-backdrop');
  backdrop.classList.remove('is-open');
  backdrop.setAttribute('aria-hidden', 'true');
}

function openQrModal(orderId) {
  const order = getActiveUserOrders().find((o) => o.id === orderId);
  if (!order || getOrderStage(order) !== 'ready') return;
  activeQrOrderId = orderId;

  const backdrop = document.getElementById('qr-modal-backdrop');
  const content = document.getElementById('qr-modal-content');

  content.innerHTML = `
    <div style="padding: 22px 24px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px;">
        <div>
          <p class="eyebrow">STALL PICKUP QR PASS</p>
          <h2 id="qr-modal-title" style="font-size: 21px;">Show QR at Canteen Stall</h2>
          <p style="margin: 4px 0 0; font-size: 13px; color: var(--ink-secondary);">
            Order <strong>#${order.id}</strong> · ${order.counter} · <strong>${order.status}</strong>
          </p>
        </div>
        <button id="close-qr-modal-btn" class="icon-btn" aria-label="Close QR pass">✕</button>
      </div>

      <div class="qr-scanner-stage">
        <div class="qr-viewfinder" id="qr-viewfinder">
          ${generateQrSvg(`VISHNU:${order.id}:${order.counter}`)}
        </div>
        <div style="text-align: center; font-size: 12.5px; color: #e2e8f0; line-height: 1.5;">
          Show this QR pass to the canteen staff at <strong>${order.counter}</strong>. Order readiness and handover are handled by the canteen portal.
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 10px; margin-top: 16px;">
        <button type="button" id="close-qr-done-btn" class="btn btn-primary btn-lg">
          Done
        </button>
      </div>
    </div>
  `;

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
}

function closeQrModal() {
  activeQrOrderId = null;
  const backdrop = document.getElementById('qr-modal-backdrop');
  backdrop.classList.remove('is-open');
  backdrop.setAttribute('aria-hidden', 'true');
}

function openTray() {
  trayOpen = true;
  const backdrop = document.getElementById('tray-backdrop');
  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
  renderTray();
}

function closeTray() {
  trayOpen = false;
  const backdrop = document.getElementById('tray-backdrop');
  backdrop.classList.remove('is-open');
  backdrop.setAttribute('aria-hidden', 'true');
}

function stopZuelPayPolling() {
  if (zuelpayPollTimer) {
    clearInterval(zuelpayPollTimer);
    zuelpayPollTimer = null;
  }
  if (zuelpayCountdownTimer) {
    clearInterval(zuelpayCountdownTimer);
    zuelpayCountdownTimer = null;
  }
}

function detectCardBrand(digits) {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(digits)) return 'Mastercard';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RuPay';
  return 'Card';
}

function luhnCheck(digits) {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function validateCardExpiry(expiryStr) {
  const match = /^(\d{2})\/(\d{2})$/.exec(String(expiryStr || '').trim());
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  return year > currentYear || (year === currentYear && month >= currentMonth);
}

function formatCardNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatCardExpiry(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

function formatCountdown(expiresAtMs) {
  const diffMs = Math.max(0, Number(expiresAtMs || 0) - Date.now());
  const totalSec = Math.floor(diffMs / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function isZuelPaySessionExpired(session) {
  return Boolean(session && session.expiresAt && Date.now() >= Number(session.expiresAt));
}

function startZuelPayCountdown() {
  if (zuelpayCountdownTimer) {
    clearInterval(zuelpayCountdownTimer);
    zuelpayCountdownTimer = null;
  }
  zuelpayCountdownTimer = setInterval(() => {
    if (!activeZuelPayCheckout || zuelpayModalStage !== 'checkout') return;
    const { session } = activeZuelPayCheckout;
    const timerEl = document.getElementById('zuelpay-timer-text');
    if (timerEl) {
      const expired = isZuelPaySessionExpired(session);
      timerEl.textContent = expired ? 'Session expired' : `Expires in ${formatCountdown(session.expiresAt)}`;
      if (expired) {
        clearInterval(zuelpayCountdownTimer);
        zuelpayCountdownTimer = null;
        renderZuelPayModal();
      }
    }
  }, 1000);
}

function closeZuelPayModal() {
  stopZuelPayPolling();
  activeZuelPayCheckout = null;
  isConfirmingZuelPay = false;
  zuelpayModalStage = 'checkout';
  zuelpaySuccessInfo = null;
  zuelpayVpaStatus = null;
  zuelpayCardError = '';
  const backdrop = document.getElementById('zuelpay-modal-backdrop');
  if (backdrop) {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
  }
}

function renderZuelPayModal() {
  if (!activeZuelPayCheckout) return;
  const { orderDraft, session } = activeZuelPayCheckout;
  const backdrop = document.getElementById('zuelpay-modal-backdrop');
  const content = document.getElementById('zuelpay-modal-content');
  if (!backdrop || !content) return;

  const isWalletTopUp = session.purpose === 'wallet_topup';
  const amount = Number(isWalletTopUp ? session.amount : (orderDraft ? orderDraft.total : session.amount));
  const itemCount = orderDraft && Array.isArray(orderDraft.items)
    ? orderDraft.items.reduce((sum, item) => sum + Number(item.qty || 1), 0)
    : 0;
  const expired = isZuelPaySessionExpired(session);
  const merchantVpa = session.merchantVpa || 'svescanteen@zuelpay';
  const refCode = session.referenceId || (orderDraft ? orderDraft.id : session.sessionId);
  const qrHtml = session.qrImageUrl
    ? `<img src="${session.qrImageUrl}" alt="Scan UPI QR Code to Pay" />`
    : generateQrSvg(session.upiDeepLink || `ZUELPAY:${session.sessionId}`);

  if (zuelpayModalStage === 'processing') {
    content.innerHTML = `
      <div class="zp-sheet">
        <div class="zp-stage-panel">
          <div class="zp-spinner-ring" aria-hidden="true"></div>
          <h3>Verifying payment with ZuelPay...</h3>
          <p>Authorizing ${formatMoney(amount)} ${isWalletTopUp ? 'for Campus Wallet' : `for Order #${orderDraft.id}`}. Please wait.</p>
        </div>
        <div class="zp-trust-footer">
          ${ICONS.lock}
          <span>256-bit Encrypted · Powered by ZuelPay · Instant Campus Settlement</span>
        </div>
      </div>
    `;
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    return;
  }

  if (zuelpayModalStage === 'success') {
    const sInfo = zuelpaySuccessInfo || {};
    content.innerHTML = `
      <div class="zp-sheet">
        <div class="zp-stage-panel zp-success-panel">
          <div class="zp-check-circle" aria-hidden="true">
            ${ICONS.check}
          </div>
          <h3>${isWalletTopUp ? `${formatMoney(amount)} Added to Campus Wallet!` : 'Payment Confirmed!'}</h3>
          <p>
            ${isWalletTopUp
        ? `Updated Wallet Balance: <strong>${formatMoney(sInfo.newBalance ?? (state.user ? state.user.balance : amount))}</strong>`
        : `Order <strong>#${orderDraft.id}</strong> confirmed via <strong>${sInfo.paymentMethod || 'ZuelPay'}</strong>.`
      }
          </p>
        </div>
        <div class="zp-trust-footer">
          ${ICONS.lock}
          <span>256-bit Encrypted · Powered by ZuelPay · Instant Campus Settlement</span>
        </div>
      </div>
    `;
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    return;
  }

  const vpaValue = zuelpayVpaStatus?.vpa ?? state.upiId ?? '';
  const upiCtaLabel = isWalletTopUp
    ? `Add ${formatMoney(amount)} via UPI`
    : `Pay ${formatMoney(amount)} via UPI`;
  const cardCtaLabel = isWalletTopUp
    ? `Add ${formatMoney(amount)} Securely`
    : `Pay ${formatMoney(amount)} Securely`;

  const upiTabHtml = `
    <div class="zp-tab-body">
      <div class="zp-qr-card">
        <div class="zp-qr-box">
          <span class="zp-corner tl" aria-hidden="true"></span>
          <span class="zp-corner tr" aria-hidden="true"></span>
          <span class="zp-corner bl" aria-hidden="true"></span>
          <span class="zp-corner br" aria-hidden="true"></span>
          ${qrHtml}
        </div>
        <div class="zp-qr-meta">
          <div class="zp-app-badges">
            ${UPI_PRIMARY_APPS.map((a) => `<span class="zp-app-chip">${a.icon}<span>${a.label}</span></span>`).join('')}
          </div>
          <div class="zp-vpa-copy">Merchant VPA: <strong>${merchantVpa}</strong></div>
        </div>
      </div>

      <div class="zp-quick-apps">
        ${UPI_PRIMARY_APPS.map(
    (app) => `
            <a
              href="${buildZuelPayUpiDeepLink({ merchantVpa, amount, orderId: refCode })}"
              class="zp-quick-app-btn"
              data-zuelpay-quick-app="${app.id}"
            >
              ${app.icon}
              <span>${app.label}</span>
            </a>
          `
  ).join('')}
      </div>

      <div class="zp-vpa-section">
        <label for="zuelpay-vpa-input" class="zp-field-label">Pay via UPI ID</label>
        <div class="zp-vpa-row">
          <input
            id="zuelpay-vpa-input"
            class="text-input"
            type="text"
            value="${String(vpaValue).replace(/"/g, '&quot;')}"
            placeholder="yourname@okaxis"
          />
          <button
            type="button"
            id="zuelpay-verify-vpa-btn"
            class="btn btn-secondary zp-verify-btn"
            ${zuelpayVpaStatus?.state === 'verifying' || expired ? 'disabled' : ''}
          >
            ${zuelpayVpaStatus?.state === 'verifying' ? 'Checking...' : 'Verify'}
          </button>
        </div>
        ${zuelpayVpaStatus?.state === 'verified'
      ? `<div class="zp-vpa-badge valid">${ICONS.check}<span>Verified · ${zuelpayVpaStatus.accountName}</span></div>`
      : zuelpayVpaStatus?.state === 'error'
        ? `<div class="zp-vpa-badge error"><span>${zuelpayVpaStatus.message}</span></div>`
        : ''
    }
      </div>

      <button
        type="button"
        id="zuelpay-upi-pay-btn"
        class="btn btn-primary btn-lg zp-pay-btn"
        ${expired || isConfirmingZuelPay ? 'disabled' : ''}
      >
        ${expired ? 'Session Expired — Close & Retry' : upiCtaLabel}
      </button>
    </div>
  `;

  const cardTabHtml = `
    <form id="zuelpay-card-form" class="zp-tab-body" novalidate>
      <div class="field-group" style="margin-bottom: 10px;">
        <div class="zp-card-label-row">
          <label for="zuelpay-card-number">Card Number</label>
          <span id="zuelpay-card-brand-badge" class="zp-card-brand-pill">Card</span>
        </div>
        <input
          id="zuelpay-card-number"
          class="text-input"
          type="text"
          inputmode="numeric"
          autocomplete="cc-number"
          maxlength="23"
          placeholder="0000 0000 0000 0000"
          required
        />
      </div>

      <div class="field-group" style="margin-bottom: 10px;">
        <label for="zuelpay-card-name">Cardholder Name</label>
        <input
          id="zuelpay-card-name"
          class="text-input"
          type="text"
          autocomplete="cc-name"
          placeholder="Name on Debit / Credit Card"
          required
        />
      </div>

      <div class="card-grid-2" style="margin-bottom: 10px;">
        <div class="field-group" style="margin-bottom: 0;">
          <label for="zuelpay-card-expiry">Expiry (MM/YY)</label>
          <input
            id="zuelpay-card-expiry"
            class="text-input"
            type="text"
            inputmode="numeric"
            autocomplete="cc-exp"
            maxlength="5"
            placeholder="MM/YY"
            required
          />
        </div>
        <div class="field-group" style="margin-bottom: 0;">
          <label for="zuelpay-card-cvv">CVV</label>
          <input
            id="zuelpay-card-cvv"
            class="text-input"
            type="password"
            inputmode="numeric"
            autocomplete="cc-csc"
            maxlength="4"
            placeholder="•••"
            required
          />
        </div>
      </div>

      ${zuelpayCardError ? `<div class="auth-alert error" style="margin: 0 0 10px;"><span>${zuelpayCardError}</span></div>` : ''}

      <button
        type="submit"
        id="zuelpay-card-pay-btn"
        class="btn btn-primary btn-lg zp-pay-btn"
        ${expired || isConfirmingZuelPay ? 'disabled' : ''}
      >
        ${expired ? 'Session Expired — Close & Retry' : cardCtaLabel}
      </button>
    </form>
  `;

  content.innerHTML = `
    <div class="zp-sheet">
      <div class="zp-header">
        <div class="zp-header-top">
          <div class="zp-brand-wrap">
            <img class="zp-crest" src="./assets/vishnu-logo.png" alt="Canoe and Cuisine" />
            <div>
              <div class="zp-brand-title">Canoe and Cuisine</div>
              <div class="zp-secured-pill">${ICONS.lock}<span>Secured by ZuelPay</span></div>
            </div>
          </div>
          <button id="close-zuelpay-modal-btn" class="icon-btn" aria-label="Close ZuelPay checkout">✕</button>
        </div>

        <div class="zp-context-row">
          <div>
            <div class="zp-context-title">
              ${isWalletTopUp ? 'Campus Wallet Top-Up' : `Order #${orderDraft.id}`}
            </div>
            <div class="zp-context-sub">
              ${isWalletTopUp
      ? `Current Balance: ${formatMoney(state.user ? state.user.balance : 0)}`
      : `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ${orderDraft.counter}`
    }
            </div>
          </div>
          <div class="zp-amount-col">
            <div id="zuelpay-modal-title" class="zp-amount-total">${formatMoney(amount)}</div>
            <div id="zuelpay-timer-text" class="zp-timer-pill ${expired ? 'expired' : ''}">
              ${expired ? 'Session expired' : `Expires in ${formatCountdown(session.expiresAt)}`}
            </div>
          </div>
        </div>
      </div>

      <div class="zp-method-tabs" role="tablist" aria-label="Payment method">
        <button
          type="button"
          role="tab"
          aria-selected="${zuelpayModalTab === 'upi' ? 'true' : 'false'}"
          class="zp-method-tab ${zuelpayModalTab === 'upi' ? 'active' : ''}"
          data-zuelpay-tab="upi"
        >
          UPI
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="${zuelpayModalTab === 'card' ? 'true' : 'false'}"
          class="zp-method-tab ${zuelpayModalTab === 'card' ? 'active' : ''}"
          data-zuelpay-tab="card"
        >
          Card
        </button>
      </div>

      ${zuelpayModalTab === 'upi' ? upiTabHtml : cardTabHtml}

      <div class="zp-trust-footer">
        ${ICONS.lock}
        <span>256-bit Encrypted · Powered by ZuelPay · Instant Campus Settlement</span>
      </div>
    </div>
  `;

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
}

function openZuelPayModal(orderDraft, session) {
  stopZuelPayPolling();
  const normalizedSession = {
    ...session,
    expiresAt: session.expiresAt || Date.now() + 5 * 60 * 1000,
    purpose: session.purpose || (orderDraft ? 'order' : 'wallet_topup')
  };
  activeZuelPayCheckout = { orderDraft, session: normalizedSession };
  isConfirmingZuelPay = false;
  zuelpayModalStage = 'checkout';
  zuelpaySuccessInfo = null;
  zuelpayCardError = '';
  zuelpayModalTab = normalizedSession.paymentMethod === 'card' ? 'card' : 'upi';
  zuelpayVpaStatus = state.upiId ? { state: 'idle', vpa: state.upiId } : null;
  renderZuelPayModal();
  startZuelPayCountdown();
}

async function verifyZuelPayVpa() {
  const inputEl = document.getElementById('zuelpay-vpa-input');
  const vpa = String(inputEl ? inputEl.value : state.upiId || '').trim().toLowerCase();
  state.upiId = vpa;
  saveState();

  zuelpayVpaStatus = { state: 'verifying', vpa };
  renderZuelPayModal();

  try {
    const res = await fetch(`${API_BASE_URL}/api/zuelpay-initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'verify-vpa', vpa })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.valid) {
      zuelpayVpaStatus = {
        state: 'error',
        vpa,
        message: data.error || 'Please enter a valid UPI ID (e.g. name@okaxis).'
      };
    } else {
      zuelpayVpaStatus = {
        state: 'verified',
        vpa: data.vpa || vpa,
        accountName: data.accountName || 'Verified UPI Account'
      };
    }
  } catch {
    const fallbackValid = /^[a-z0-9._-]{2,256}@[a-z0-9.-]{2,64}$/i.test(vpa);
    zuelpayVpaStatus = fallbackValid
      ? { state: 'verified', vpa, accountName: 'Verified UPI Handle' }
      : { state: 'error', vpa, message: 'Please enter a valid UPI ID (e.g. name@okaxis).' };
  }
  renderZuelPayModal();
}

async function confirmZuelPayPayment({ paymentMethodLabel }) {
  if (!activeZuelPayCheckout || isConfirmingZuelPay) return;
  const { orderDraft, session } = activeZuelPayCheckout;
  if (isZuelPaySessionExpired(session)) {
    renderZuelPayModal();
    return;
  }

  isConfirmingZuelPay = true;
  zuelpayModalStage = 'processing';
  if (zuelpayCountdownTimer) {
    clearInterval(zuelpayCountdownTimer);
    zuelpayCountdownTimer = null;
  }
  renderZuelPayModal();

  const isWalletTopUp = session.purpose === 'wallet_topup';
  const amount = Number(isWalletTopUp ? session.amount : orderDraft.total);
  const delayPromise = new Promise((resolve) => setTimeout(resolve, 1500));

  try {
    if (isWalletTopUp) {
      const uid = (auth && auth.currentUser && auth.currentUser.uid) || (state.user && state.user.uid);
      const confirmPromise = fetch(`${API_BASE_URL}/api/zuelpay-initiate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'wallet-confirm',
          sessionId: session.sessionId,
          referenceId: session.referenceId,
          uid,
          amount,
          paymentMethod: paymentMethodLabel
        })
      }).then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data.ok) {
          throw new Error(data.error || 'Wallet top-up verification failed.');
        }
        return data;
      });

      const [confirmData] = await Promise.all([confirmPromise, delayPromise]);
      let updatedBalance =
        typeof confirmData.newBalance === 'number'
          ? confirmData.newBalance
          : (state.user ? state.user.balance : 0) + amount;

      if (isFirebaseConfigured() && db && auth && auth.currentUser) {
        try {
          const freshSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
          if (freshSnap.exists() && typeof freshSnap.data().balance === 'number') {
            updatedBalance = freshSnap.data().balance;
          }
        } catch { }
      }

      if (state.user) {
        state.user.balance = updatedBalance;
      }
      if (confirmData.transaction) {
        state.walletTransactions = [
          confirmData.transaction,
          ...(state.walletTransactions || []).filter((t) => t.id !== confirmData.transaction.id)
        ];
      }
      saveState();

      zuelpaySuccessInfo = { newBalance: updatedBalance, paymentMethod: paymentMethodLabel };
      zuelpayModalStage = 'success';
      renderZuelPayModal();
      render();

      await new Promise((resolve) => setTimeout(resolve, 1200));
      closeZuelPayModal();
      showToast(`${formatMoney(amount)} added to Campus Wallet!`);
      return;
    }

    let callbackResult = {
      ok: true,
      sessionId: session.sessionId,
      orderId: orderDraft.id,
      paymentMethod: paymentMethodLabel,
      callbackStatus: 'PAID',
      transactionId: session.transactionId || `ZP-TXN-${Date.now().toString(36).toUpperCase()}`
    };

    const confirmPromise = fetch(`${API_BASE_URL}/api/zuelpay-initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'order-confirm',
        sessionId: session.sessionId,
        orderId: orderDraft.id,
        paymentMethod: paymentMethodLabel,
        status: 'PAID',
        transactionId: callbackResult.transactionId
      })
    })
      .then(async (r) => (r.ok ? r.json().catch(() => callbackResult) : callbackResult))
      .catch(() => callbackResult);

    const [resolvedCallback] = await Promise.all([confirmPromise, delayPromise]);
    callbackResult = resolvedCallback && resolvedCallback.ok ? resolvedCallback : callbackResult;

    const paidOrder = {
      ...orderDraft,
      status: 'Paid',
      transactionId:
        (callbackResult && callbackResult.transactionId) ||
        session.transactionId ||
        session.sessionId,
      paymentMethod: paymentMethodLabel
    };

    if (isFirebaseConfigured() && db && auth && auth.currentUser) {
      try {
        await setDoc(doc(db, 'orders', paidOrder.id), paidOrder);
      } catch (err) {
        console.error('Firestore ZuelPay order commit failed:', err);
        showToast(formatFirebaseError(err, 'Order saved locally; Firestore sync failed.'));
      }
    }

    const activeUid = paidOrder.uid || getActiveUserUid();
    state.orders = [
      paidOrder,
      ...state.orders.filter((o) => o && o.uid === activeUid && o.id !== paidOrder.id)
    ];
    state.cart = {};
    saveState();

    zuelpaySuccessInfo = { paymentMethod: paymentMethodLabel };
    zuelpayModalStage = 'success';
    renderZuelPayModal();

    await new Promise((resolve) => setTimeout(resolve, 1200));
    closeZuelPayModal();
    navigate('orders');
    showToast(`Order #${paidOrder.id} confirmed! Being prepared now.`);
  } catch (err) {
    console.error('ZuelPay confirmation failed:', err);
    isConfirmingZuelPay = false;
    zuelpayModalStage = 'checkout';
    if (zuelpayModalTab === 'card') {
      zuelpayCardError = err && err.message ? err.message : 'Payment confirmation failed.';
    } else {
      showToast(err && err.message ? err.message : 'Payment confirmation failed.');
    }
    renderZuelPayModal();
    startZuelPayCountdown();
  }
}

async function placePrepaidOrder() {
  const items = getCartItems();
  if (!items.length || isProcessingPayment) return;
  if (!state.user || (isFirebaseConfigured() && !isUserAuthenticated())) {
    showToast('Please log in to pay and schedule your order.');
    closeTray();
    navigate('login');
    return;
  }
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const activePayMethod = state.paymentMethod === 'wallet' ? 'wallet' : 'zuelpay';

  if (activePayMethod === 'wallet' && state.user.balance < total) {
    showToast('Insufficient wallet balance. Add money to Wallet or pay via ZuelPay.');
    return;
  }

  isProcessingPayment = true;
  renderTray();

  const estimate = getTimingEstimate();
  const token = `CR-${Math.floor(500 + Math.random() * 499)}`;
  const firebaseUid =
    auth && auth.currentUser ? auth.currentUser.uid : state.user.uid || state.user.campusId;
  const counter =
    state.selectedSlot === 'asap' ? 'Counter A · Lake View' : 'Express Shelf B · Lake View';

  const orderDraft = {
    id: token,
    uid: firebaseUid,
    campusId: state.user.campusId,
    createdAt: Date.now(),
    arrivalTimeMs: estimate.arrivalMs,
    waitMinutes: estimate.waitMinutes,
    slotLabel: estimate.slotLabel,
    counter,
    status: 'Paid',
    approvedAt: null,
    paymentMethod: 'Campus Wallet',
    transactionId: `PAY-${Math.floor(100000 + Math.random() * 899999)}`,
    total,
    items: items.map((i) => ({ name: i.name, qty: i.qty, price: i.price }))
  };

  if (activePayMethod === 'zuelpay') {
    let session = null;
    try {
      const response = await fetch(`${API_BASE_URL}/api/zuelpay-initiate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: token,
          amount: total,
          total,
          currency: 'INR',
          paymentMethod: 'upi',
          upiApp: state.upiApp || 'UPI',
          upiId: state.upiId,
          customer: {
            uid: firebaseUid,
            campusId: state.user.campusId,
            name: state.user.name,
            email: state.user.email
          },
          items: orderDraft.items,
          slotLabel: estimate.slotLabel,
          counter
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        throw new Error(data.error || 'Failed to initiate ZuelPay checkout.');
      }
      session = data;
    } catch (err) {
      // Graceful fallback if deployed statically without the Node backend running
      const fallbackParams = new URLSearchParams({
        pa: 'svescanteen@zuelpay',
        pn: 'Canoe and Cuisine SVES',
        tr: token,
        tn: `Campus Canteen Order ${token}`,
        am: Number(total).toFixed(2),
        cu: 'INR'
      });
      const deepLink = `upi://pay?${fallbackParams.toString()}`;
      session = {
        ok: true,
        sessionId: `ZP-${Date.now().toString(36).toUpperCase()}`,
        referenceId: token,
        orderId: token,
        amount: total,
        currency: 'INR',
        paymentMethod: 'upi',
        upiApp: state.upiApp || 'UPI',
        purpose: 'order',
        merchantVpa: 'svescanteen@zuelpay',
        upiDeepLink: deepLink,
        appIntentUrl: deepLink,
        expiresAt: Date.now() + 5 * 60 * 1000
      };
      console.warn('ZuelPay backend unreachable, using client fallback:', err && err.message ? err.message : err);
    }

    isProcessingPayment = false;
    closeTray();
    openZuelPayModal(orderDraft, session);
    return;
  }

  // Campus Wallet payment
  state.user.balance = Math.max(0, state.user.balance - total);

  if (isFirebaseConfigured() && db && auth && auth.currentUser) {
    try {
      await setDoc(doc(db, 'orders', token), orderDraft);
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        balance: increment(-total),
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.error('Firestore wallet order sync failed:', err);
      showToast(formatFirebaseError(err, 'Order saved locally; Firestore sync failed.'));
    }
  }

  const activeUid = orderDraft.uid || getActiveUserUid();
  state.orders = [
    orderDraft,
    ...state.orders.filter((o) => o && o.uid === activeUid && o.id !== orderDraft.id)
  ];
  state.cart = {};
  isProcessingPayment = false;
  saveState();
  closeTray();
  navigate('orders');
  showToast(`Order #${token} confirmed! Being prepared now.`);
}

function render() {
  renderHeader();
  renderMain();
  if (trayOpen) renderTray();
}

// Fluid Lerp Interactive Gradient Background & Card Pointer Glow
let pointerRaf = null;
let targetX = 50;
let targetY = 28;
let currentX = 50;
let currentY = 28;

function tickPointerLerp() {
  currentX += (targetX - currentX) * 0.065;
  currentY += (targetY - currentY) * 0.065;

  document.documentElement.style.setProperty('--mx', `${currentX.toFixed(2)}%`);
  document.documentElement.style.setProperty('--my', `${currentY.toFixed(2)}%`);

  if (Math.abs(targetX - currentX) > 0.04 || Math.abs(targetY - currentY) > 0.04) {
    pointerRaf = requestAnimationFrame(tickPointerLerp);
  } else {
    pointerRaf = null;
  }
}

window.addEventListener('resize', updateNavGlider);

document.addEventListener('pointermove', (e) => {
  targetX = (e.clientX / window.innerWidth) * 100;
  targetY = (e.clientY / window.innerHeight) * 100;

  if (!pointerRaf) {
    pointerRaf = requestAnimationFrame(tickPointerLerp);
  }

  const card = e.target.closest('.dish-card');
  if (card) {
    const rect = card.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    card.style.setProperty('--cx', `${cx}px`);
    card.style.setProperty('--cy', `${cy}px`);
  }
});

// Event Delegation
document.addEventListener('click', (e) => {
  const navTarget = e.target.closest('[data-nav]');
  if (navTarget) {
    if (navTarget.id === 'tray-browse-btn') closeTray();
    navigate(navTarget.dataset.nav);
    return;
  }

  const categoryBtn = e.target.closest('[data-category]');
  if (categoryBtn) {
    state.category = categoryBtn.dataset.category;
    renderMain();
    return;
  }

  const allergenBtn = e.target.closest('[data-toggle-allergen]');
  if (allergenBtn) {
    const allergen = allergenBtn.dataset.toggleAllergen;
    if (state.avoidAllergens.includes(allergen)) {
      state.avoidAllergens = state.avoidAllergens.filter((a) => a !== allergen);
    } else {
      state.avoidAllergens = [...state.avoidAllergens, allergen];
    }
    saveState();
    renderMain();
    return;
  }

  const openDishBtn = e.target.closest('[data-open-dish]');
  if (openDishBtn) {
    openDishModal(openDishBtn.dataset.openDish);
    return;
  }

  const addDishBtn = e.target.closest('[data-add-dish]');
  if (addDishBtn) {
    updateCart(addDishBtn.dataset.addDish, 1);
    return;
  }

  const incDishBtn = e.target.closest('[data-inc-dish]');
  if (incDishBtn) {
    updateCart(incDishBtn.dataset.incDish, 1);
    return;
  }

  const decDishBtn = e.target.closest('[data-dec-dish]');
  if (decDishBtn) {
    updateCart(decDishBtn.dataset.decDish, -1);
    return;
  }

  const prefillBtn = e.target.closest('[data-signup-prefill]');
  if (prefillBtn) {
    signupPrefillId = prefillBtn.dataset.signupPrefill || '';
    navigate('signup');
    return;
  }

  const roleBtn = e.target.closest('[data-signup-role]');
  if (roleBtn) {
    signupRole = roleBtn.dataset.signupRole;
    renderMain();
    return;
  }

  if (e.target.id === 'signup-back-btn') {
    signupStep = 1;
    signupOtpDelivery = '';
    authError = '';
    renderMain();
    return;
  }

  if (e.target.id === 'signup-resend-btn') {
    authError = '';
    renderMain();
    if (signupPending) {
      dispatchSignupOtpEmail({
        email: signupPending.email,
        name: signupPending.name,
        campusId: signupPending.campusId
      });
    }
    return;
  }

  if (e.target.id === 'forgot-resend-btn') {
    forgotStep = 1;
    forgotResetEmail = '';
    forgotResetToken = '';
    authError = '';
    renderMain();
    return;
  }

  const payMethodBtn = e.target.closest('[data-pay-method]');
  if (payMethodBtn) {
    state.paymentMethod = payMethodBtn.dataset.payMethod;
    saveState();
    renderTray();
    return;
  }

  const upiAppBtn = e.target.closest('[data-upi-app]');
  if (upiAppBtn) {
    state.upiApp = upiAppBtn.dataset.upiApp;
    saveState();
    renderTray();
    return;
  }

  if (e.target.id === 'other-upi-apps-btn' || e.target.closest('#other-upi-apps-btn')) {
    showOtherUpiApps = !showOtherUpiApps;
    renderTray();
    if (showOtherUpiApps) {
      const upiInput = document.getElementById('upi-id-input');
      if (upiInput) upiInput.focus();
    }
    return;
  }

  const openQrBtn = e.target.closest('[data-open-qr]');
  if (openQrBtn) {
    openQrModal(openQrBtn.dataset.openQr);
    return;
  }

  const pwToggleBtn = e.target.closest('[data-toggle-password]');
  if (pwToggleBtn) {
    const targetId = pwToggleBtn.dataset.togglePassword;
    const pwInput = targetId ? document.getElementById(targetId) : null;
    if (pwInput) {
      const showing = pwInput.type === 'password';
      pwInput.type = showing ? 'text' : 'password';
      pwToggleBtn.innerHTML = showing ? ICONS.eyeOff : ICONS.eye;
      pwToggleBtn.setAttribute('aria-label', showing ? 'Hide password' : 'Show password');
      pwToggleBtn.setAttribute('aria-pressed', showing ? 'true' : 'false');
      pwToggleBtn.setAttribute('title', showing ? 'Hide password' : 'Show password');
      pwInput.focus();
    }
    return;
  }

  if (e.target.id === 'tray-toggle-btn' || e.target.closest('#tray-toggle-btn')) {
    openTray();
    return;
  }

  if (e.target.id === 'close-tray-btn' || e.target.id === 'tray-backdrop') {
    closeTray();
    return;
  }

  if (e.target.id === 'close-dish-modal-btn' || e.target.id === 'dish-modal-backdrop') {
    closeDishModal();
    return;
  }

  const infoModalBtn = e.target.closest('[data-info-modal]');
  if (infoModalBtn) {
    openInfoModal(infoModalBtn.dataset.infoModal);
    return;
  }

  if (e.target.id === 'close-info-modal-btn' || e.target.id === 'info-modal-backdrop') {
    closeInfoModal();
    return;
  }

  if (e.target.id === 'info-go-menu-btn') {
    closeInfoModal();
    navigate('menu');
    return;
  }

  const scrollFeaturesBtn = e.target.closest('[data-scroll-features]');
  if (scrollFeaturesBtn) {
    const featuresEl = document.getElementById('welcome-features');
    if (featuresEl) {
      featuresEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      featuresEl.querySelectorAll('.step-card').forEach((card) => {
        card.classList.add('is-highlighted');
        setTimeout(() => card.classList.remove('is-highlighted'), 1400);
      });
    }
    return;
  }

  const copyContactBtn = e.target.closest('[data-copy-contact]');
  if (copyContactBtn) {
    const val = copyContactBtn.dataset.copyContact;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).catch(() => { });
    }
    showToast(`Copied to clipboard: ${val}`);
    return;
  }

  if (
    e.target.id === 'close-qr-modal-btn' ||
    e.target.id === 'close-qr-done-btn' ||
    e.target.id === 'qr-modal-backdrop'
  ) {
    closeQrModal();
    return;
  }

  if (
    e.target.id === 'close-zuelpay-modal-btn' ||
    e.target.id === 'zuelpay-modal-backdrop'
  ) {
    if (!isConfirmingZuelPay) closeZuelPayModal();
    return;
  }

  const zuelpayTabBtn = e.target.closest('[data-zuelpay-tab]');
  if (zuelpayTabBtn && !isConfirmingZuelPay) {
    zuelpayModalTab = zuelpayTabBtn.dataset.zuelpayTab === 'card' ? 'card' : 'upi';
    zuelpayCardError = '';
    renderZuelPayModal();
    return;
  }

  if (e.target.id === 'zuelpay-verify-vpa-btn') {
    verifyZuelPayVpa();
    return;
  }

  if (e.target.id === 'zuelpay-upi-pay-btn') {
    const vpaInput = document.getElementById('zuelpay-vpa-input');
    const typedVpa = vpaInput ? vpaInput.value.trim() : '';
    if (typedVpa && (!zuelpayVpaStatus || zuelpayVpaStatus.state !== 'verified')) {
      if (!/^[a-z0-9._-]{2,256}@[a-z0-9.-]{2,64}$/i.test(typedVpa)) {
        zuelpayVpaStatus = {
          state: 'error',
          vpa: typedVpa,
          message: 'Please enter a valid UPI ID or verify it before paying.'
        };
        renderZuelPayModal();
        return;
      }
    }
    const label = typedVpa
      ? `ZuelPay · UPI (${typedVpa})`
      : `ZuelPay · ${(activeZuelPayCheckout && activeZuelPayCheckout.session.upiApp) || 'UPI'}`;
    confirmZuelPayPayment({ paymentMethodLabel: label });
    return;
  }

  const walletChipBtn = e.target.closest('[data-wallet-chip]');
  if (walletChipBtn) {
    const amt = Number(walletChipBtn.dataset.walletChip);
    if (Number.isFinite(amt)) {
      walletTopUpAmount = amt;
      walletTopUpError = '';
      renderMain();
    }
    return;
  }

  if (e.target.id === 'wallet-proceed-pay-btn') {
    const inputEl = document.getElementById('wallet-topup-amount-input');
    const amt = inputEl ? inputEl.value : walletTopUpAmount;
    initiateWalletTopUpCheckout(amt);
    return;
  }

  if (e.target.id === 'modal-add-btn' && activeDishModalId) {
    updateCart(activeDishModalId, 1);
    openDishModal(activeDishModalId);
    showToast('Added to prepaid tray');
    return;
  }

  if (e.target.id === 'drawer-login-btn') {
    closeTray();
    navigate('login');
    return;
  }

  if (e.target.id === 'drawer-topup-btn') {
    closeTray();
    navigate('login');
    setTimeout(() => {
      const el = document.getElementById('wallet-topup-amount-input');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    }, 80);
    return;
  }

  if (e.target.id === 'place-prepaid-order-btn') {
    placePrepaidOrder();
    return;
  }

  if (e.target.id === 'logout-btn') {
    if (isFirebaseConfigured() && auth && auth.currentUser) {
      signOut(auth).catch((err) => console.error('Firebase signOut error:', err));
    }
    state.user = null;
    resetUserScopedSession({ preserveCart: false });
    if (trayOpen) closeTray();
    saveState();
    render();
    showToast('Signed out of campus account');
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'menu-search-input') {
    const val = e.target.value;
    const cursor = e.target.selectionStart;
    state.search = val;
    renderMain();
    const restored = document.getElementById('menu-search-input');
    if (restored) {
      restored.focus();
      restored.setSelectionRange(cursor, cursor);
    }
  } else if (e.target.id === 'upi-id-input') {
    state.upiId = e.target.value;
    saveState();
  } else if (e.target.id === 'wallet-topup-amount-input') {
    const val = Number(e.target.value);
    walletTopUpAmount = Number.isFinite(val) && val > 0 ? Math.round(val) : 0;
    walletTopUpError = '';
    const payBtn = document.getElementById('wallet-proceed-pay-btn');
    if (payBtn && !isToppingUp) {
      payBtn.textContent = `Proceed to Pay ${formatMoney(walletTopUpAmount)}`;
    }
    document.querySelectorAll('[data-wallet-chip]').forEach((chip) => {
      chip.classList.toggle('active', Number(chip.dataset.walletChip) === walletTopUpAmount);
    });
  } else if (e.target.id === 'zuelpay-vpa-input') {
    state.upiId = e.target.value;
    if (zuelpayVpaStatus && zuelpayVpaStatus.state !== 'idle') {
      zuelpayVpaStatus = { state: 'idle', vpa: e.target.value };
      const existingBadge = document.querySelector('.zp-vpa-badge');
      if (existingBadge) existingBadge.remove();
    }
    saveState();
  } else if (e.target.id === 'zuelpay-card-number') {
    const formatted = formatCardNumber(e.target.value);
    e.target.value = formatted;
    const digits = formatted.replace(/\D/g, '');
    const brandBadge = document.getElementById('zuelpay-card-brand-badge');
    if (brandBadge) {
      brandBadge.textContent = digits.length > 0 ? detectCardBrand(digits) : 'Card';
    }
  } else if (e.target.id === 'zuelpay-card-expiry') {
    e.target.value = formatCardExpiry(e.target.value);
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'hide-flagged-checkbox') {
    state.hideFlagged = e.target.checked;
    saveState();
    renderMain();
  } else if (e.target.id === 'slot-select' || e.target.id === 'drawer-slot-select') {
    state.selectedSlot = e.target.value;
    saveState();
    render();
  } else if (e.target.id === 'custom-time-input') {
    state.customTime = e.target.value;
    saveState();
    render();
  }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id === 'login-form') {
    e.preventDefault();
    if (isAuthSubmitting) return;
    const email = document.getElementById('login-email').value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;

    if (!isValidCampusEmail(email)) {
      authError = 'Only @vishnu.edu.in campus email addresses are allowed to sign in.';
      renderMain();
      return;
    }

    if (!isFirebaseConfigured() || !auth) {
      authError = 'Firebase Authentication is not configured.';
      renderMain();
      return;
    }

    isAuthSubmitting = true;
    authError = '';
    authNotFoundId = '';
    renderMain();
    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      await syncUserProfileFromFirestore(credential.user);
      showToast(`Signed in as ${state.user.name}`);
      navigate('menu');
    } catch (err) {
      authError = formatFirebaseError(err, 'Unable to sign in.');
      renderMain();
    } finally {
      isAuthSubmitting = false;
    }
  } else if (e.target.id === 'signup-form') {
    e.preventDefault();
    const collegeId = document.getElementById('signup-college-id').value.trim().toUpperCase();
    const fullName = document.getElementById('signup-name').value.trim();
    const email = document.getElementById('signup-email').value.trim().toLowerCase();
    const password = document.getElementById('signup-password').value;
    const confirm = document.getElementById('signup-confirm').value;

    if (!/^[A-Za-z0-9-]{2,32}$/.test(collegeId)) {
      authError = 'College ID must be 2–32 characters using only letters, numbers, or hyphens.';
      renderMain();
      return;
    }

    if (!isValidCampusEmail(email)) {
      authError = 'Sign-up is restricted to @vishnu.edu.in campus email addresses.';
      renderMain();
      return;
    }

    const passwordError = validateStrongPassword(password);
    if (passwordError) {
      authError = passwordError;
      renderMain();
      return;
    }

    if (password !== confirm) {
      authError = 'Passwords do not match. Please re-enter.';
      renderMain();
      return;
    }

    authError = '';
    signupPending = {
      campusId: collegeId,
      name: fullName,
      role: signupRole,
      email,
      password,
      balance: 0
    };
    signupStep = 2;
    dispatchSignupOtpEmail({
      email,
      name: fullName,
      campusId: collegeId
    });
  } else if (e.target.id === 'signup-otp-form') {
    e.preventDefault();
    if (isAuthSubmitting) return;
    if (!signupPending) {
      signupStep = 1;
      renderMain();
      return;
    }

    const otp = document.getElementById('signup-otp-input').value.trim();
    if (!/^\d{6}$/.test(otp)) {
      authError = 'Please enter the 6-digit OTP sent to your verification email.';
      renderMain();
      return;
    }

    if (!isValidCampusEmail(signupPending.email)) {
      authError = 'Sign-up is restricted to @vishnu.edu.in campus email addresses.';
      signupStep = 1;
      renderMain();
      return;
    }

    if (!isFirebaseConfigured() || !auth || !db) {
      authError = 'Firebase Authentication and Firestore must be configured to activate accounts.';
      renderMain();
      return;
    }

    const pendingUser = {
      ...signupPending,
      email: String(signupPending.email || '').trim().toLowerCase()
    };
    isAuthSubmitting = true;
    isSyncingAuthSignup = true;
    authError = '';
    renderMain();

    try {
      const verifyRes = await fetch(`${API_BASE_URL}/api/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          email: pendingUser.email,
          otp
        })
      });
      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok || verifyData.success !== true) {
        authError = verifyData.error || 'Invalid or expired 6-digit OTP. Please check your verification email.';
        isAuthSubmitting = false;
        isSyncingAuthSignup = false;
        renderMain();
        return;
      }

      const credential = await createUserWithEmailAndPassword(auth, pendingUser.email, pendingUser.password);
      await updateProfile(credential.user, { displayName: pendingUser.name });

      const userProfile = {
        uid: credential.user.uid,
        campusId: pendingUser.campusId,
        name: pendingUser.name,
        role: pendingUser.role,
        email: pendingUser.email,
        balance: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      await setDoc(doc(db, 'users', credential.user.uid), userProfile);

      const prevUid = state.user && state.user.uid ? state.user.uid : '';
      resetUserScopedSession({ preserveCart: !prevUid });
      state.user = {
        uid: credential.user.uid,
        name: pendingUser.name,
        role: pendingUser.role,
        campusId: pendingUser.campusId,
        email: pendingUser.email,
        balance: 0,
        isFirebaseUser: true
      };
      authError = '';
      signupPrefillId = '';
      signupStep = 1;
      signupPending = null;
      signupOtpDelivery = '';
      saveState();
      subscribeToUserOrders(credential.user.uid);
      syncWalletHistory(credential.user.uid);
      showToast(`Verified! Account activated for ${pendingUser.campusId}.`);
      navigate('menu');
    } catch (err) {
      console.error('Firebase signup failed:', err);
      authError = formatFirebaseError(err, 'Unable to create Firebase account.');
      isAuthSubmitting = false;
      isSyncingAuthSignup = false;
      renderMain();
    } finally {
      isAuthSubmitting = false;
      isSyncingAuthSignup = false;
    }
  } else if (e.target.id === 'forgot-request-form') {
    e.preventDefault();
    if (isAuthSubmitting) return;
    const targetEmail = document.getElementById('forgot-identifier').value.trim().toLowerCase();

    if (!isValidCampusEmail(targetEmail)) {
      authError = 'Password recovery is restricted to @vishnu.edu.in campus email addresses.';
      renderMain();
      return;
    }

    if (!isFirebaseConfigured() || !auth) {
      authError = 'Firebase Authentication is not configured.';
      renderMain();
      return;
    }

    isAuthSubmitting = true;
    authError = '';
    renderMain();
    try {
      const res = await fetch(`${API_BASE_URL}/api/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'forgot-request',
          email: targetEmail,
          appUrl: window.location.origin
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success !== true) {
        authError = data.error || data.details || 'Unable to send password reset email.';
        return;
      }
      forgotResetEmail = targetEmail;
      forgotStep = 2;
      showToast(`Campus Canteen reset link sent to ${targetEmail} (5 min expiry)`);
    } catch (err) {
      console.error('Campus Canteen password reset request failed:', err);
      authError = err?.message
        ? `Could not reach the password reset server: ${err.message}`
        : 'Unable to send password reset email.';
    } finally {
      isAuthSubmitting = false;
      renderMain();
    }
  } else if (e.target.id === 'forgot-reset-form') {
    e.preventDefault();
    if (isAuthSubmitting) return;
    const newPassword = document.getElementById('forgot-new-password').value;
    const confirmPassword = document.getElementById('forgot-confirm-password').value;

    const pwError = validateStrongPassword(newPassword);
    if (pwError) {
      authError = pwError;
      renderMain();
      return;
    }

    if (newPassword !== confirmPassword) {
      authError = 'Passwords do not match. Please re-enter.';
      renderMain();
      return;
    }

    isAuthSubmitting = true;
    authError = '';
    renderMain();
    try {
      const res = await fetch(`${API_BASE_URL}/api/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'forgot-reset',
          token: forgotResetToken,
          email: forgotResetEmail,
          newPassword
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success !== true) {
        authError = data.error || data.details || 'Unable to update password. Please request a new reset link.';
        return;
      }
      forgotStep = 1;
      forgotResetEmail = '';
      forgotResetToken = '';
      showToast('Password updated! Sign in with your new password.');
      navigate('login');
    } catch (err) {
      console.error('Campus Canteen password reset failed:', err);
      authError = err?.message
        ? `Could not reach the password reset server: ${err.message}`
        : 'Unable to update password.';
    } finally {
      isAuthSubmitting = false;
      if (state.view === 'forgot') renderMain();
    }
  } else if (e.target.id === 'zuelpay-card-form') {
    e.preventDefault();
    if (isConfirmingZuelPay) return;
    const cardInput = document.getElementById('zuelpay-card-number');
    const nameInput = document.getElementById('zuelpay-card-name');
    const expiryInput = document.getElementById('zuelpay-card-expiry');
    const cvvInput = document.getElementById('zuelpay-card-cvv');

    const rawDigits = String(cardInput ? cardInput.value : '').replace(/\D/g, '');
    const holderName = String(nameInput ? nameInput.value : '').trim();
    const expiryVal = String(expiryInput ? expiryInput.value : '').trim();
    const cvvVal = String(cvvInput ? cvvInput.value : '').replace(/\D/g, '');

    if (!luhnCheck(rawDigits)) {
      zuelpayCardError = 'Please enter a valid 13–19 digit debit or credit card number.';
      renderZuelPayModal();
      return;
    }
    if (holderName.length < 2) {
      zuelpayCardError = 'Please enter the cardholder name as shown on the card.';
      renderZuelPayModal();
      return;
    }
    if (!validateCardExpiry(expiryVal)) {
      zuelpayCardError = 'Please enter a valid future expiry date (MM/YY).';
      renderZuelPayModal();
      return;
    }
    if (!/^\d{3,4}$/.test(cvvVal)) {
      zuelpayCardError = 'Please enter a valid 3 or 4 digit CVV.';
      renderZuelPayModal();
      return;
    }

    const brand = detectCardBrand(rawDigits);
    const last4 = rawDigits.slice(-4);
    if (cardInput) cardInput.value = '';
    if (cvvInput) cvvInput.value = '';
    zuelpayCardError = '';

    confirmZuelPayPayment({ paymentMethodLabel: `ZuelPay · ${brand} •••• ${last4}` });
  } else if (e.target.id === 'contact-inquiry-form') {
    e.preventDefault();
    contactTicketId = `INQ-${Math.floor(100 + Math.random() * 899)}`;
    openInfoModal('contact');
    showToast(`Inquiry ${contactTicketId} sent to Lake View Canteen!`);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (activeDishModalId) closeDishModal();
    if (activeInfoTopic) closeInfoModal();
    if (activeQrOrderId) closeQrModal();
    if (activeZuelPayCheckout && !isConfirmingZuelPay) closeZuelPayModal();
    if (trayOpen) closeTray();
  }
});

// Live clock & order countdown updater
setInterval(() => {
  renderHeader();
  if (activeQrOrderId) {
    const activeOrd = getActiveUserOrders().find((o) => o.id === activeQrOrderId);
    if (!activeOrd || getOrderStage(activeOrd) !== 'ready') {
      closeQrModal();
    }
  }
  if (state.view === 'orders') {
    renderMain();
  }
}, 20000);

(function checkResetLinkParams() {
  try {
    const params = new URLSearchParams(window.location.search);
    const token = String(params.get('resetToken') || '').trim();
    const email = String(params.get('email') || '').trim().toLowerCase();
    if (token && isValidCampusEmail(email)) {
      forgotResetToken = token;
      forgotResetEmail = email;
      forgotStep = 3;
      state.view = 'forgot';
      authError = '';
      if (window.history && window.history.replaceState) {
        window.history.replaceState({}, '', window.location.pathname || '/');
      }
      fetch(`${API_BASE_URL}/api/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'forgot-validate', token, email })
      })
        .then((res) => res.json().catch(() => ({})).then((data) => ({ ok: res.ok, data })))
        .then(({ ok, data }) => {
          if (!ok || data.success !== true) {
            authError = data.error || 'This password reset link is invalid or expired (5-minute limit).';
            if (state.view === 'forgot') renderMain();
          }
        })
        .catch(() => {});
    }
  } catch { }
})();

render();
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(updateNavGlider);
}

if (isFirebaseConfigured() && auth) {
  onAuthStateChanged(auth, async (firebaseUser) => {
    if (isSyncingAuthSignup) return;
    if (firebaseUser) {
      try {
        await syncUserProfileFromFirestore(firebaseUser);
      } catch (err) {
        console.error('Failed to sync Firestore user profile:', err);
      }
    } else if (
      state.user ||
      state.orders.length > 0 ||
      state.walletTransactions.length > 0 ||
      state.upiId
    ) {
      state.user = null;
      resetUserScopedSession({ preserveCart: false });
      saveState();
      render();
    }
  });
}
