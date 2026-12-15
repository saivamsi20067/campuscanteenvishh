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
const CAMPUS_EMAIL_REGEX = /^[^\s@]+@vishnu\.edu\.in$/i;

function isValidCampusEmail(email) {
  return CAMPUS_EMAIL_REGEX.test(String(email || '').trim());
}

function isValidRoleRegistrationEmail(email, role) {
  const clean = String(email || '').trim().toLowerCase();
  if (!CAMPUS_EMAIL_REGEX.test(clean)) return false;
  const localPart = clean.split('@')[0] || '';
  if (role === 'Faculty') {
    return /^[a-z]/i.test(localPart) && !localPart.startsWith('2');
  }
  return localPart.startsWith('2');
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
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
  closeX: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  vegLogo: `<svg class="diet-mark-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="3.5" fill="#ffffff" stroke="#15803d" stroke-width="2.2"/><circle cx="12" cy="12" r="5" fill="#15803d"/></svg>`,
  nonVegLogo: `<svg class="diet-mark-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="3.5" fill="#ffffff" stroke="#dc2626" stroke-width="2.2"/><polygon points="12,6.5 17.5,16.5 6.5,16.5" fill="#dc2626"/></svg>`
};

function isNonVegDish(dish) {
  if (!dish) return false;
  if (dish.foodType === 'non-veg') return true;
  return Array.isArray(dish.dietary) && dish.dietary.some((d) => /non[-\s]?veg/i.test(d));
}

function getDishDietLogo(dish) {
  return isNonVegDish(dish) ? ICONS.nonVegLogo : ICONS.vegLogo;
}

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
    paymentMethod: 'razorpay',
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
      paymentMethod: parsed.paymentMethod === 'wallet' ? 'wallet' : 'razorpay',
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
        dietFilter: ['veg', 'non-veg'].includes(parsed.dietFilter) ? parsed.dietFilter : 'all',
        search: '',
        avoidAllergens: parsed.avoidAllergens || [],
        hideFlagged: Boolean(parsed.hideFlagged),
        selectedSlot: parsed.selectedSlot || 'asap',
        customTime: parsed.customTime || '',
        paymentMethod: scoped ? scoped.paymentMethod : 'razorpay',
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
    dietFilter: 'all',
    search: '',
    avoidAllergens: [],
    hideFlagged: false,
    selectedSlot: 'asap',
    customTime: '',
    paymentMethod: 'razorpay',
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
let bugTicketId = '';
let isSubmittingSupport = false;
let supportSubmitError = '';
let isProcessingPayment = false;
let shouldAnimateView = true;
let authError = '';
let authNotFoundId = '';
let loginEmailDraft = '';
let forgotEmailDraft = '';
let signupDraft = { campusId: '', name: '', email: '' };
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
let isVerifyingRazorpay = false;
let showOtherUpiApps = false;
let unsubscribeOrders = null;
let unsubscribeUserSession = null;
let unsubscribeUserProfile = null;
let unsubscribeKitchenSettings = null;
let unsubscribeMenuAvailability = null;
let menuAvailabilityMap = {};
let liveKitchenApproxWait = null;
const highlightedPrepOrderIds = new Set();
const lastKnownPrepUpdates = new Map();
const lastKnownOrderStages = new Map();
let studentAudioCtx = null;
let studentBellAudioEl = null;
let studentBellBlobUrl = '';
let isClaimingLoginSession = false;
let isHandlingRemoteLogout = false;
let activeLocalSessionToken = '';
let newlyConfirmedOrderId = '';

function isMobileDevice() {
  return (
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent || ''
    ) ||
    (navigator.maxTouchPoints > 1 && window.innerWidth <= 900)
  );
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

function getSessionStorageKey(uid) {
  return `${STORAGE_KEY}_session_${uid}`;
}

function getStoredSessionToken(uid) {
  if (!uid) return '';
  try {
    return String(localStorage.getItem(getSessionStorageKey(uid)) || '').trim();
  } catch {
    return '';
  }
}

function setStoredSessionToken(uid, token) {
  if (!uid || !token) return;
  activeLocalSessionToken = token;
  try {
    localStorage.setItem(getSessionStorageKey(uid), token);
  } catch {
    // Ignore storage quota issues
  }
}

function clearStoredSessionToken(uid) {
  activeLocalSessionToken = '';
  if (!uid) return;
  try {
    localStorage.removeItem(getSessionStorageKey(uid));
  } catch {
    // Ignore storage quota issues
  }
}

function createRandomSessionToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function getDeviceLabel() {
  const ua = String(navigator.userAgent || '');
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Browser';
  if (/Android/i.test(ua)) return 'Android Browser';
  if (/Mac/i.test(ua)) return 'macOS Browser';
  if (/Windows/i.test(ua)) return 'Windows Browser';
  return 'Web Browser';
}

async function claimSingleDeviceSession(uid) {
  if (!isFirebaseConfigured() || !db || !uid) return '';
  const newSessionId = createRandomSessionToken();
  setStoredSessionToken(uid, newSessionId);
  await setDoc(doc(db, 'user_sessions', uid), {
    uid,
    sessionId: newSessionId,
    deviceLabel: getDeviceLabel().slice(0, 120),
    updatedAt: serverTimestamp()
  });
  return newSessionId;
}

async function handleForcedRemoteSignOut(otherDeviceLabel) {
  if (isHandlingRemoteLogout) return;
  isHandlingRemoteLogout = true;
  try {
    const currentUid = getActiveUserUid() || (state.user && state.user.uid) || '';
    clearStoredSessionToken(currentUid);
    state.user = null;
    resetUserScopedSession({ preserveCart: false });
    if (trayOpen) closeTray();
    saveState();
    if (isFirebaseConfigured() && auth && auth.currentUser) {
      await signOut(auth).catch((err) => console.warn('Remote signOut warning:', err));
    }
    const reasonSuffix = otherDeviceLabel ? ` (${otherDeviceLabel})` : '';
    authError = `You were automatically signed out because your account was signed in on another device${reasonSuffix}. Only one active device session is allowed.`;
    state.view = 'login';
    render();
    showToast('Signed out: account logged in on another device');
  } finally {
    isHandlingRemoteLogout = false;
  }
}

function subscribeToUserSession(uid) {
  if (!isFirebaseConfigured() || !db || !uid) return;
  if (unsubscribeUserSession) {
    unsubscribeUserSession();
    unsubscribeUserSession = null;
  }

  const sessionRef = doc(db, 'user_sessions', uid);
  unsubscribeUserSession = onSnapshot(
    sessionRef,
    (snapshot) => {
      if (isClaimingLoginSession || isSyncingAuthSignup || isHandlingRemoteLogout) return;
      if (getActiveUserUid() !== uid) return;
      if (!snapshot.exists()) return;
      const data = snapshot.data() || {};
      const remoteSessionId = String(data.sessionId || '').trim();
      const localSessionId = activeLocalSessionToken || getStoredSessionToken(uid);
      if (remoteSessionId && (!localSessionId || remoteSessionId !== localSessionId)) {
        handleForcedRemoteSignOut(data.deviceLabel || '');
      }
    },
    (err) => {
      console.warn('Session listener warning:', err && err.message ? err.message : err);
    }
  );
}

function resetUserScopedSession({ preserveCart = false } = {}) {
  if (unsubscribeOrders) {
    unsubscribeOrders();
    unsubscribeOrders = null;
  }
  if (unsubscribeUserSession) {
    unsubscribeUserSession();
    unsubscribeUserSession = null;
  }
  if (unsubscribeUserProfile) {
    unsubscribeUserProfile();
    unsubscribeUserProfile = null;
  }
  highlightedPrepOrderIds.clear();
  lastKnownPrepUpdates.clear();
  lastKnownOrderStages.clear();
  state.orders = [];
  state.walletTransactions = [];
  state.paymentMethod = 'razorpay';
  state.upiApp = 'GPay';
  state.upiId = '';
  if (!preserveCart) {
    state.cart = {};
  }
  isVerifyingRazorpay = false;
  walletTopUpAmount = 500;
  walletTopUpError = '';
  if (activeQrOrderId) closeQrModal();
  hideRazorpayProcessingOverlay();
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

  if (isFirebaseConfigured() && db && !isClaimingLoginSession) {
    const localToken = activeLocalSessionToken || getStoredSessionToken(targetUid);
    try {
      const sessionSnap = await getDoc(doc(db, 'user_sessions', targetUid));
      if (sessionSnap.exists()) {
        const sData = sessionSnap.data() || {};
        const remoteToken = String(sData.sessionId || '').trim();
        if (remoteToken && (!localToken || remoteToken !== localToken)) {
          await handleForcedRemoteSignOut(sData.deviceLabel || '');
          return null;
        }
        if (remoteToken) {
          activeLocalSessionToken = remoteToken;
        }
      } else {
        await claimSingleDeviceSession(targetUid);
      }
    } catch (sessionErr) {
      console.warn('Single-device session check warning:', sessionErr);
    }
  }

  const userRef = doc(db, 'users', targetUid);
  const snap = await getDoc(userRef);
  if (getActiveUserUid() && getActiveUserUid() !== targetUid) return null;
  if (snap.exists()) {
    const data = snap.data();
    const resolvedBalance =
      typeof data.balance === 'number'
        ? data.balance
        : typeof data.walletBalance === 'number'
          ? data.walletBalance
          : 0;
    state.user = {
      uid: targetUid,
      name: data.name || firebaseUser.displayName || 'Campus User',
      role: data.role || 'Student',
      campusId: data.campusId || 'CAMPUS',
      email: data.email || firebaseUser.email || '',
      balance: resolvedBalance,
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
  subscribeToUserSession(targetUid);
  subscribeToUserProfile(targetUid);
  subscribeToUserOrders(targetUid);
  syncWalletHistory(targetUid);
  return state.user;
}

function subscribeToKitchenSettings() {
  if (!isFirebaseConfigured() || !db) return;
  if (unsubscribeKitchenSettings) {
    unsubscribeKitchenSettings();
    unsubscribeKitchenSettings = null;
  }
  unsubscribeKitchenSettings = onSnapshot(
    doc(db, 'kitchenSettings', 'live'),
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data() || {};
      const mins = Number(data.approxWaitMinutes);
      if (Number.isFinite(mins) && mins >= 1 && mins <= 120) {
        liveKitchenApproxWait = Math.round(mins);
        state.queueBufferMinutes = liveKitchenApproxWait;
        if (state.view === 'menu') renderMain();
        if (trayOpen) renderTray();
      }
    },
    (err) => {
      console.warn('Kitchen settings listener warning:', err && err.message ? err.message : err);
    }
  );
}

function subscribeToMenuAvailability() {
  if (!isFirebaseConfigured() || !db) return;
  if (unsubscribeMenuAvailability) {
    unsubscribeMenuAvailability();
    unsubscribeMenuAvailability = null;
  }
  unsubscribeMenuAvailability = onSnapshot(
    doc(db, 'kitchenSettings', 'menuAvailability'),
    (snapshot) => {
      const data = snapshot.exists() ? snapshot.data() || {} : {};
      menuAvailabilityMap = data.items && typeof data.items === 'object' ? data.items : {};
      if (state.view === 'menu') renderMain();
      if (activeDishModalId) openDishModal(activeDishModalId);
      if (trayOpen) renderTray();
    },
    (err) => {
      console.warn('Menu availability listener warning:', err && err.message ? err.message : err);
    }
  );
}

function getDishAvailability(dishId) {
  const entry = menuAvailabilityMap && menuAvailabilityMap[dishId];
  if (!entry || typeof entry !== 'object') {
    return { status: 'available', isBookable: true, availableFrom: '', badgeLabel: '', badgeClass: '' };
  }
  const status = String(entry.status || 'available');
  const availableFrom = String(entry.availableFrom || '').trim();
  if (status === 'paused') {
    return {
      status: 'paused',
      isBookable: false,
      availableFrom,
      badgeLabel: 'Booking Paused',
      badgeClass: 'is-paused'
    };
  }
  if (status === 'out_of_stock') {
    return {
      status: 'out_of_stock',
      isBookable: false,
      availableFrom,
      badgeLabel: 'Out of Stock',
      badgeClass: 'is-out-of-stock'
    };
  }
  if (status === 'available_from') {
    const label = availableFrom
      ? `Will be available from ${availableFrom}`
      : 'Will be available shortly';
    return {
      status: 'available_from',
      isBookable: false,
      availableFrom,
      badgeLabel: label,
      badgeClass: 'is-available-from'
    };
  }
  return { status: 'available', isBookable: true, availableFrom: '', badgeLabel: '', badgeClass: '' };
}

function mergeWalletHistoryEntries(uid, walletHistoryArr) {
  if (!Array.isArray(walletHistoryArr) || !walletHistoryArr.length) return;
  const existing = Array.isArray(state.walletTransactions) ? state.walletTransactions : [];
  const seenKeys = new Set(
    existing.map((t) => String(t.id || t.referenceId || `${t.description}_${t.timestampMs}`))
  );
  const additions = [];
  for (const entry of walletHistoryArr) {
    if (!entry || typeof entry !== 'object') continue;
    const txId = String(
      entry.id || entry.referenceId || `refund-${entry.orderId || ''}-${entry.timestampMs || Date.now()}`
    );
    if (seenKeys.has(txId)) continue;
    seenKeys.add(txId);
    additions.push({
      id: txId,
      uid,
      referenceId: entry.referenceId || entry.orderId || txId,
      type: entry.type || 'REFUND',
      amount: Number(entry.amount) || 0,
      paymentMethod: entry.paymentMethod || 'Campus Wallet',
      status: entry.status || 'CREDITED',
      description: entry.description || entry.note || 'Campus Wallet Refund',
      timestampMs: Number(entry.timestampMs) || Date.now()
    });
  }
  if (additions.length) {
    state.walletTransactions = [...additions, ...existing].sort(
      (a, b) => (Number(b.timestampMs) || 0) - (Number(a.timestampMs) || 0)
    );
  }
}

function subscribeToUserProfile(uid) {
  if (!isFirebaseConfigured() || !db || !uid) return;
  if (unsubscribeUserProfile) {
    unsubscribeUserProfile();
    unsubscribeUserProfile = null;
  }
  unsubscribeUserProfile = onSnapshot(
    doc(db, 'users', uid),
    (snapshot) => {
      if (getActiveUserUid() !== uid || !snapshot.exists() || !state.user) return;
      const data = snapshot.data() || {};
      const nextBalance =
        typeof data.balance === 'number'
          ? data.balance
          : typeof data.walletBalance === 'number'
            ? data.walletBalance
            : state.user.balance;
      const balanceChanged = nextBalance !== state.user.balance;
      state.user = {
        ...state.user,
        balance: nextBalance
      };
      if (Array.isArray(data.walletHistory)) {
        mergeWalletHistoryEntries(uid, data.walletHistory);
      }
      if (balanceChanged || Array.isArray(data.walletHistory)) {
        saveState();
        renderHeader();
        if (state.view === 'login') renderMain();
        if (trayOpen) renderTray();
      }
    },
    (err) => {
      console.warn('User profile listener warning:', err && err.message ? err.message : err);
    }
  );
}

async function syncWalletHistory(uid) {
  if (!uid) return;
  try {
    const res = await fetch(`${API_BASE_URL}/api/verify-razorpay-payment`, {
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

function ensureStudentCompletionAudioEl() {
  if (studentBellAudioEl) return studentBellAudioEl;
  try {
    const sampleRate = 22050;
    const durationSec = 0.72;
    const totalSamples = Math.floor(sampleRate * durationSec);
    const buffer = new ArrayBuffer(44 + totalSamples * 2);
    const view = new DataView(buffer);
    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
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
      { freq: 587.33, start: 0.0, dur: 0.24 },
      { freq: 880.0, start: 0.11, dur: 0.26 },
      { freq: 1174.66, start: 0.22, dur: 0.48 }
    ];
    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / sampleRate;
      let sample = 0;
      for (const n of notes) {
        if (t >= n.start && t <= n.start + n.dur) {
          const dt = t - n.start;
          const env = Math.min(1, dt / 0.012) * Math.exp(-6.2 * dt);
          sample += env * (0.65 * Math.sin(2 * Math.PI * n.freq * dt) + 0.22 * Math.sin(2 * Math.PI * n.freq * 2 * dt));
        }
      }
      const clamped = Math.max(-0.92, Math.min(0.92, sample * 0.85));
      view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
    }
    studentBellBlobUrl = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
    studentBellAudioEl = new Audio(studentBellBlobUrl);
    studentBellAudioEl.preload = 'auto';
    studentBellAudioEl.volume = 1.0;
    return studentBellAudioEl;
  } catch {
    return null;
  }
}

function playStudentCompletionWavFallback() {
  try {
    const el = ensureStudentCompletionAudioEl();
    if (!el) return;
    el.muted = false;
    el.volume = 1.0;
    el.currentTime = 0;
    el.play().catch(() => {});
  } catch { }
}

function unlockStudentAudio() {
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) {
      if (!studentAudioCtx) studentAudioCtx = new AudioCtor();
      if (studentAudioCtx.state !== 'running') {
        studentAudioCtx.resume().catch(() => {});
        const osc = studentAudioCtx.createOscillator();
        const gain = studentAudioCtx.createGain();
        gain.gain.setValueAtTime(0.0001, studentAudioCtx.currentTime);
        osc.connect(gain);
        gain.connect(studentAudioCtx.destination);
        osc.start(studentAudioCtx.currentTime);
        osc.stop(studentAudioCtx.currentTime + 0.02);
      }
    }
    const el = ensureStudentCompletionAudioEl();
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
  } catch { }
}

function playStudentOrderCompletedSound() {
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      playStudentCompletionWavFallback();
      return;
    }
    if (!studentAudioCtx) studentAudioCtx = new AudioCtor();
    const triggerWebAudio = () => {
      const comp = studentAudioCtx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-3, studentAudioCtx.currentTime);
      comp.ratio.setValueAtTime(4, studentAudioCtx.currentTime);
      const master = studentAudioCtx.createGain();
      master.gain.setValueAtTime(0.85, studentAudioCtx.currentTime);
      comp.connect(master);
      master.connect(studentAudioCtx.destination);

      const now = studentAudioCtx.currentTime + 0.01;
      [587.33, 880, 1174.66].forEach((freq, i) => {
        const osc = studentAudioCtx.createOscillator();
        const gain = studentAudioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.1);
        gain.gain.setValueAtTime(0.001, now + i * 0.1);
        gain.gain.linearRampToValueAtTime(0.7, now + i * 0.1 + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.34);
        osc.connect(gain);
        gain.connect(comp);
        osc.start(now + i * 0.1);
        osc.stop(now + i * 0.1 + 0.36);
      });
    };
    if (studentAudioCtx.state === 'running') {
      triggerWebAudio();
    } else {
      studentAudioCtx
        .resume()
        .then(() => {
          if (studentAudioCtx.state === 'running') triggerWebAudio();
          else playStudentCompletionWavFallback();
        })
        .catch(() => playStudentCompletionWavFallback());
    }
  } catch {
    playStudentCompletionWavFallback();
  }
}

document.addEventListener('pointerdown', unlockStudentAudio, { capture: true, passive: true });
document.addEventListener('touchstart', unlockStudentAudio, { capture: true, passive: true });
document.addEventListener('click', unlockStudentAudio, { capture: true, passive: true });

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

      let completedOrderToastShown = false;
      for (const order of remoteOrders) {
        const updatedMarker = Number(order.prepTimeUpdatedAt || 0);
        const prevMarker = lastKnownPrepUpdates.get(order.id);
        if (prevMarker !== undefined && updatedMarker > prevMarker) {
          highlightedPrepOrderIds.add(order.id);
          showToast(
            `Kitchen updated prep estimate for #${order.id} (~${order.approxPrepMinutes || order.waitMinutes} mins)`
          );
          setTimeout(() => {
            highlightedPrepOrderIds.delete(order.id);
            if (state.view === 'orders') renderMain();
          }, 4200);
        }
        lastKnownPrepUpdates.set(order.id, updatedMarker);

        const nextStage = getOrderStage(order);
        const prevStage = lastKnownOrderStages.get(order.id);
        if (prevStage !== undefined && prevStage !== 'completed' && nextStage === 'completed') {
          playStudentOrderCompletedSound();
          showToast(`Order #${order.id} picked up! Enjoy your meal.`);
          completedOrderToastShown = true;
        }
        lastKnownOrderStages.set(order.id, nextStage);
      }

      if (activeQrOrderId) {
        const activeOrder = remoteOrders.find((o) => o.id === activeQrOrderId);
        if (activeOrder && getOrderStage(activeOrder) !== 'ready') {
          closeQrModal();
          if (getOrderStage(activeOrder) === 'cancelled') {
            showToast(`Order #${activeOrder.id} was ${String(activeOrder.status || 'cancelled').toLowerCase()}.`);
          } else if (getOrderStage(activeOrder) === 'completed' && !completedOrderToastShown) {
            playStudentOrderCompletedSound();
            showToast(`Order #${activeOrder.id} picked up! Enjoy your meal.`);
          }
        }
      }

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
    await launchRazorpayCheckout({
      purpose: 'wallet_topup',
      amount,
      uid,
      campusId: state.user.campusId,
      email: state.user.email,
      name: state.user.name
    });
  } catch (err) {
    console.error('Wallet top-up initiation failed:', err);
    walletTopUpError = err && err.message ? err.message : 'Could not initiate Razorpay checkout.';
    showToast(walletTopUpError);
  } finally {
    isToppingUp = false;
    if (state.view === 'login') renderMain();
  }
}

async function dispatchSignupOtpEmail({ email, name, campusId, role }) {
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
      body: JSON.stringify({ email: cleanEmail, name, campusId, role })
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
  showToast(`6-digit OTP emailed to ${cleanEmail} — check your inbox & spam folder`);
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
        dietFilter: state.dietFilter,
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
  const liveWait =
    Number.isFinite(liveKitchenApproxWait) && liveKitchenApproxWait >= 1
      ? liveKitchenApproxWait
      : state.queueBufferMinutes;
  const totalWait = items.length ? Math.max(maxDishWait + 4, liveWait) : liveWait;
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
        liveWaitMinutes: liveWait,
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
    liveWaitMinutes: liveWait,
    countdownMinutes: offset,
    arrivalMs,
    slotLabel: slot.label
  };
}

function getDishArrivalClock(dish) {
  const estimate = getTimingEstimate();
  if (state.selectedSlot === 'asap') {
    const wait = Math.max(dish.waitMinutes + 4, estimate.liveWaitMinutes || state.queueBufferMinutes);
    return formatClock(Date.now() + wait * 60000);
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
  isAuthSubmitting = false;
  isClaimingLoginSession = false;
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
  if (delta > 0) {
    const avail = getDishAvailability(dishId);
    if (!avail.isBookable) {
      const dish = DISHES.find((d) => d.id === dishId);
      showToast(`${dish ? dish.name : 'This item'}: ${avail.badgeLabel}`);
      return;
    }
  }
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

function getOrderStage(order) {
  if (!order) return 'preparing';
  const status = String(order.status || '').trim();
  if (status === 'Rejected' || status === 'Cancelled') {
    return 'cancelled';
  }
  if (
    status === 'Approved & Picked Up' ||
    status === 'Completed' ||
    status === 'Picked Up'
  ) {
    return 'completed';
  }
  if (status === 'Ready for Pickup' || status === 'Order Ready') {
    return 'ready';
  }
  return 'preparing';
}

function formatOrderPaymentMethod(order) {
  if (!order) return 'Razorpay';
  if (order.paymentDetails) return String(order.paymentDetails);
  const raw = String(order.paymentMethod || '').toLowerCase();
  if (raw === 'wallet' || raw === 'campus wallet') return 'Campus Wallet';
  if (raw === 'razorpay') return 'Razorpay';
  return order.paymentMethod || 'Razorpay';
}

function escapeHtmlAttr(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderQrIntoElement(container, payloadText, size = 180) {
  if (!container) return;
  container.innerHTML = '';
  const text = String(payloadText || '');
  if (typeof window.QRCode === 'function') {
    try {
      new window.QRCode(container, {
        text,
        width: size,
        height: size,
        colorDark: '#0F172A',
        colorLight: '#FFFFFF',
        correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
      });
      return;
    } catch (err) {
      console.warn('QRCode library render fallback:', err);
    }
  }
  container.innerHTML = generateQrSvg(text);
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
            <li><button type="button" class="details-action-link" data-info-modal="bug">Report a Bug</button></li>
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
    if (state.dietFilter === 'veg' && isNonVegDish(dish)) return false;
    if (state.dietFilter === 'non-veg' && !isNonVegDish(dish)) return false;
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
        <span>${Number.isFinite(liveKitchenApproxWait) ? 'Live Kitchen Wait (Approx.):' : 'Prep + Queue Wait:'} <strong>~${estimate.waitMinutes} min</strong></span>
        <span class="arrival-pill">Est. Ready ~${formatClock(estimate.arrivalMs)}</span>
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

        <div class="diet-filter-pills" role="group" aria-label="Filter by Veg or Non-Veg">
          <button type="button" class="diet-filter-btn ${state.dietFilter === 'all' ? 'active' : ''}" data-diet-filter="all">
            <span>All</span>
          </button>
          <button type="button" class="diet-filter-btn ${state.dietFilter === 'veg' ? 'active' : ''}" data-diet-filter="veg">
            ${ICONS.vegLogo}
            <span>Veg</span>
          </button>
          <button type="button" class="diet-filter-btn ${state.dietFilter === 'non-veg' ? 'active' : ''}" data-diet-filter="non-veg">
            ${ICONS.nonVegLogo}
            <span>Non-Veg</span>
          </button>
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
          const avail = getDishAvailability(dish.id);
          return `
                  <article class="dish-card ${isFlagged ? 'allergen-flagged' : ''} ${!avail.isBookable ? 'is-unavailable' : ''}" style="background: ${dish.gradient}">
                    <div>
                      <div class="dish-media" data-open-dish="${dish.id}">
                        <img src="${dish.image}" alt="${dish.name}" loading="lazy" />
                        <div class="dish-media-overlay"></div>
                        <div class="dish-media-top">
                          <span class="diet-badge">${getDishDietLogo(dish)}<span>${dish.dietary[0]}</span></span>
                          <span class="price-tag">${formatMoney(dish.price)}</span>
                        </div>
                        ${!avail.isBookable
              ? `<span class="dish-media-avail-badge ${avail.badgeClass}">${avail.badgeLabel}</span>`
              : ''
            }
                      </div>
                    </div>

                    <div class="dish-body-content">
                      <div>
                        <div class="dish-category-tag">${dish.category}</div>
                        <h3 class="dish-title">${dish.name}</h3>
                        <p class="dish-desc">${dish.description}</p>
                      </div>

                      ${!avail.isBookable
              ? `<div class="dish-avail-inline-note ${avail.badgeClass}">${avail.badgeLabel}</div>`
              : ''
            }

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
                        ${!avail.isBookable
              ? `<button class="btn btn-secondary btn-sm" disabled>${avail.status === 'out_of_stock' ? 'Out of Stock' : avail.status === 'paused' ? 'Paused' : 'Unavailable'}</button>`
              : qty === 0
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
            <div class="wallet-topup-label">Add Money via Razorpay (UPI, Card, NetBanking)</div>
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
                ${isToppingUp ? 'Opening Razorpay...' : `Proceed to Pay ${formatMoney(Number(walletTopUpAmount) || 0)}`}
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
                            <div class="wallet-history-meta">${tx.paymentMethod || 'Razorpay'} · Payment ID: ${tx.referenceId || tx.id} · ${formatClock(tx.timestampMs || Date.now())}</div>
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
              value="${String(loginEmailDraft || '').replace(/"/g, '&quot;')}"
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
  const defaultId = (signupPending && signupPending.campusId) || signupDraft.campusId || signupPrefillId;
  const defaultName = (signupPending && signupPending.name) || signupDraft.name || '';
  const defaultEmail = (signupPending && signupPending.email) || signupDraft.email || '';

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
                    pattern="[^\s@]+@vishnu\.edu\.in"
                    title="Only @vishnu.edu.in campus email addresses are allowed"
                    placeholder="name@vishnu.edu.in"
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

                <button type="submit" class="btn btn-primary btn-lg" style="width: 100%;" ${isAuthSubmitting ? 'disabled' : ''}>
                  ${isAuthSubmitting ? 'Sending OTP...' : 'Send Verification OTP'}
                </button>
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
                      <span>Check your inbox and spam folder for the 6-digit verification code.</span>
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
      ? 'Enter your registered @vishnu.edu.in email to receive a password reset link (expires in 5 minutes; check your inbox and spam folder).'
      : forgotStep === 2
        ? 'A Campus Canteen reset email has been sent to your registered email address. Check your inbox and spam folder.'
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
                    value="${String(forgotEmailDraft || '').replace(/"/g, '&quot;')}"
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
          const stage = getOrderStage(order);
          const isCancelled = stage === 'cancelled';
          const isCompleted = stage === 'completed';
          const isReady = stage === 'ready';
          const createdMs = getOrderCreatedMs(order) || now;
          const approxPrepMinutes = Number(
            order.approxPrepMinutes || order.waitMinutes || liveKitchenApproxWait || 15
          );
          const estimatedReadyMs = Number(
            order.estimatedReadyAt || order.arrivalTimeMs || (createdMs + approxPrepMinutes * 60000)
          );
          const readyAtMs = order.readyAt || estimatedReadyMs;
          const completedAtMs = order.approvedAt || now;
          const isBeingPrepared = order.status === 'Being Prepared' || order.status === 'Preparing';
          const isPrepHighlighted = highlightedPrepOrderIds.has(order.id);
          const paymentLabel = formatOrderPaymentMethod(order);
          const paymentRef = order.razorpayPaymentId || order.transactionId || 'N/A';
          const qrPayload = JSON.stringify({ orderId: order.id, tokenId: order.id });
          const refundAmt = Number(order.refundAmount || order.totalAmount || order.total || 0);
          const isRefunded = order.refundStatus === 'refunded' || Boolean(order.refundId);
          const isWalletRefund =
            String(order.paymentMethod || '').toLowerCase() === 'wallet' ||
            String(order.paymentMethod || '').toLowerCase() === 'campus wallet';

          let statusLabel = 'Order Confirmed';
          let statusClass = 'paid';
          if (isCancelled) {
            statusLabel = order.status === 'Cancelled' ? 'Cancelled' : 'Rejected';
            statusClass = 'cancelled';
          } else if (isCompleted) {
            statusLabel = 'Completed ✓';
            statusClass = 'approved';
          } else if (isReady) {
            statusLabel = 'Order is Ready';
            statusClass = 'ready';
          } else if (isBeingPrepared) {
            statusLabel = 'Being Prepared';
            statusClass = 'preparing';
          } else if (order.status && order.status !== 'Paid' && order.status !== 'Pending Acceptance') {
            statusLabel = order.status;
          }

          const timelineSteps = [
            {
              title: 'Order Confirmed',
              time: formatClock(createdMs),
              state: isCancelled ? 'cancelled-origin' : 'done'
            },
            {
              title: isCancelled ? `✕ ${statusLabel}` : 'Being Prepared',
              time: isCancelled
                ? formatClock(order.refundedAt || now)
                : stage === 'preparing'
                  ? `Approx. ~${approxPrepMinutes} mins`
                  : formatClock(createdMs),
              state: isCancelled ? 'cancelled' : stage === 'preparing' ? 'active' : 'done'
            },
            {
              title: 'Order Ready',
              time: isCancelled ? '—' : isReady || isCompleted ? formatClock(readyAtMs) : `Est. ${formatClock(estimatedReadyMs)}`,
              state: isCancelled ? 'pending' : isCompleted ? 'done' : isReady ? 'active' : 'pending'
            },
            {
              title: isCancelled ? 'Refunded' : 'Picked Up',
              time: isCancelled ? (isRefunded ? `✓ ${formatMoney(refundAmt)}` : 'Initiated') : isCompleted ? formatClock(completedAtMs) : 'At stall',
              state: isCancelled ? 'pending' : isCompleted ? 'done' : 'pending'
            }
          ];

          return `
                  <article class="order-card ${isCancelled ? 'is-cancelled-card' : ''} ${newlyConfirmedOrderId === order.id ? 'is-just-confirmed' : ''}">
                    <div class="order-card-head">
                      <div>
                        <div class="order-code">Token #${order.id}</div>
                        <div style="font-size: 12px; color: var(--ink-muted);">${order.slotLabel || 'Pickup ASAP'} · ${order.counter}</div>
                      </div>
                      <span class="status-pill ${statusClass}">${isCancelled ? `✕ ${statusLabel}` : statusLabel}</span>
                    </div>

                    <div class="order-timing-grid">
                      <div>
                        <span>Order Status</span>
                        <strong>${isCancelled ? `✕ ${statusLabel}` : isCompleted ? 'Completed' : isReady ? 'Ready for Pickup' : isBeingPrepared ? 'Being Prepared' : 'Order Confirmed'}</strong>
                      </div>
                      <div>
                        <span>Pickup Counter</span>
                        <strong>${order.counter}</strong>
                      </div>
                      <div>
                        <span>${isCancelled && isRefunded ? 'Refunded' : 'Paid Online'}</span>
                        <strong>${formatMoney(order.total)}</strong>
                      </div>
                    </div>

                    <div class="order-timeline" aria-label="Order tracking timeline">
                      ${timelineSteps
              .map(
                (step) => `
                          <div class="timeline-step is-${step.state}">
                            <div class="timeline-dot" aria-hidden="true">${step.state === 'done' ? ICONS.check : step.state === 'cancelled' ? ICONS.closeX : ''}</div>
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
                      Paid via ${paymentLabel} · ${String(paymentRef).startsWith('pay_') ? 'Razorpay Payment ID' : 'Ref'}: <strong>${paymentRef}</strong>
                    </div>

                    ${isCancelled
              ? `
                          <div class="order-cancelled-banner">
                            <div>
                              <strong>Order ${statusLabel} by Canteen</strong>
                              <p>${order.cancelReason || 'Order could not be fulfilled at this time.'}</p>
                            </div>
                            ${isRefunded
                  ? `<span class="order-refund-badge">✓ ${formatMoney(refundAmt)} Refunded · ${order.refundId && !isWalletRefund ? `Ref: ${order.refundId}` : 'Wallet Credited'}</span>`
                  : `<span class="order-refund-badge">✓ ${formatMoney(refundAmt)} Refund Initiated</span>`
                }
                          </div>
                        `
              : isCompleted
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
                            <div class="mini-qr-box" data-qr-payload="${escapeHtmlAttr(qrPayload)}"></div>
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
                          <div class="order-prep-estimate-box ${isPrepHighlighted ? 'is-prep-highlighted' : ''}">
                            <div class="order-prep-estimate-main">
                              <strong>${isBeingPrepared ? 'Kitchen Preparing Your Order' : 'Order Confirmed · Sent to Kitchen'}</strong>
                              <div class="order-prep-estimate-time">
                                Approx. ~${approxPrepMinutes} mins · Est. ${formatClock(estimatedReadyMs)}
                              </div>
                              <div class="order-prep-estimate-note">
                                Approximate time only — may vary with kitchen rush. Your pickup QR will appear here once ready.
                              </div>
                            </div>
                            <span class="status-pill preparing">${isBeingPrepared ? 'Preparing' : 'Confirmed'}</span>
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
      main.querySelectorAll('[data-qr-payload]').forEach((el) => {
        renderQrIntoElement(el, el.dataset.qrPayload, 88);
      });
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
  const unavailableInTray = items.filter((item) => !getDishAvailability(item.id).isBookable);
  const hasUnavailableTrayItems = unavailableInTray.length > 0;
  const isLoggedIn = Boolean(state.user && (!isFirebaseConfigured() || isUserAuthenticated()));
  const activePayMethod = state.paymentMethod === 'wallet' ? 'wallet' : 'razorpay';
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
          <span style="font-size: 12px; font-weight: 700;">Razorpay Standard Checkout</span>
          <span class="status-pill scheduled" style="padding: 2px 8px; font-size: 10px;">Test Mode · UPI · Card</span>
        </div>
        <div style="font-size: 12px; color: var(--ink-secondary); line-height: 1.45;">
          Continue to open Razorpay Test Mode checkout to pay securely via UPI, Cards, Wallets, or NetBanking.
        </div>
      </div>
    `;
  }

  body.innerHTML = `
    ${hasUnavailableTrayItems
      ? `<div class="tray-unavail-banner">Some items in your tray are unavailable right now (${unavailableInTray.map((i) => `${i.name}: ${getDishAvailability(i.id).badgeLabel}`).join(' · ')}). Remove them to proceed.</div>`
      : ''
    }
    <div style="display: flex; flex-direction: column; gap: 10px;">
      ${items
      .map(
        (item) => {
          const itemAvail = getDishAvailability(item.id);
          return `
        <div class="tray-item">
          <div class="tray-item-left">
            <img class="tray-item-thumb" src="${item.image}" alt="${item.name}" />
            <div>
              <div style="font-weight: 600; font-size: 14px;">${item.name}</div>
              <div style="font-size: 12px; color: ${!itemAvail.isBookable ? '#DC2626' : 'var(--ink-muted)'};">
                ${!itemAvail.isBookable ? itemAvail.badgeLabel : `${formatMoney(item.price)} · ${item.waitMinutes} min wait`}
              </div>
            </div>
          </div>
          <div class="qty-stepper">
            <button class="qty-btn" data-dec-dish="${item.id}">−</button>
            <span class="qty-val">${item.qty}</span>
            <button class="qty-btn" data-inc-dish="${item.id}" ${!itemAvail.isBookable ? 'disabled' : ''}>+</button>
          </div>
        </div>
      `;
        }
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
        <button type="button" class="pay-tab ${activePayMethod === 'razorpay' ? 'active' : ''}" data-pay-method="razorpay">Razorpay</button>
        <button type="button" class="pay-tab ${activePayMethod === 'wallet' ? 'active' : ''}" data-pay-method="wallet">Wallet</button>
      </div>
    </div>

    ${paymentPanelHtml}

    ${isLoggedIn
      ? `
          <button id="place-prepaid-order-btn" class="btn btn-primary btn-lg" ${insufficientWallet || isProcessingPayment || hasUnavailableTrayItems ? 'disabled' : ''}>
            ${hasUnavailableTrayItems
        ? 'Remove Unavailable Items'
        : isProcessingPayment
        ? activePayMethod === 'wallet'
          ? 'Processing Campus Wallet...'
          : 'Opening Razorpay...'
        : insufficientWallet
          ? 'Top Up Wallet or Use Razorpay'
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
  const avail = getDishAvailability(dish.id);

  content.innerHTML = `
    <div class="modal-hero" style="background: ${dish.gradient}">
      <div style="display: flex; justify-content: space-between; align-items: flex-start;">
        <span class="dish-category-tag" style="display: inline-flex; align-items: center; gap: 6px;">${getDishDietLogo(dish)}<span>${dish.category} · ${dish.dietary.join(' · ')}</span></span>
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

      ${!avail.isBookable ? `<div class="dish-avail-inline-note ${avail.badgeClass}" style="margin-bottom: 10px;">${avail.badgeLabel}</div>` : ''}

      <div style="display: flex; justify-content: flex-end; gap: 10px; padding-top: 4px;">
        <button id="modal-add-btn" class="btn btn-primary" ${!avail.isBookable ? 'disabled' : ''}>
          ${!avail.isBookable ? avail.badgeLabel : qty > 0 ? `Add Another (${qty} in tray)` : `Add to Prepaid Tray · ${formatMoney(dish.price)}`}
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

        ${supportSubmitError
        ? `<div class="auth-alert error" role="alert"><span>${supportSubmitError}</span></div>`
        : ''
      }

        ${contactTicketId
        ? `
              <div class="auth-alert info">
                <strong>Complaint / Inquiry Submitted (${contactTicketId})</strong>
                <span>Sent directly to the Canteen Kitchen Portal. Our staff desk will review and follow up shortly.</span>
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
              <option>Food Quality / Missing Item</option>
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
            <button type="button" class="auth-link" data-info-modal="bug">Found a technical issue? Report a Bug →</button>
            <button type="submit" id="contact-submit-btn" class="btn btn-primary" ${isSubmittingSupport ? 'disabled' : ''}>
              ${isSubmittingSupport ? 'Sending...' : 'Send Message'}
            </button>
          </div>
        </form>
      </div>
    `;
  } else if (topic === 'bug') {
    const preName = state.user ? state.user.name : '';
    const preEmail = state.user ? state.user.email : '';
    content.innerHTML = `
      <div style="padding: 24px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 14px;">
          <div>
            <p class="eyebrow">APP DIAGNOSTICS · CAMPUS CANTEEN</p>
            <h2 id="info-modal-title" style="font-size: 22px;">Report a Bug</h2>
          </div>
          <button id="close-info-modal-btn" class="icon-btn" aria-label="Close modal">✕</button>
        </div>

        ${supportSubmitError
        ? `<div class="auth-alert error" role="alert"><span>${supportSubmitError}</span></div>`
        : ''
      }

        ${bugTicketId
        ? `
              <div class="auth-alert info">
                <strong>Bug Report Logged (${bugTicketId})</strong>
                <span>Thank you! Your report is visible to the Kitchen &amp; Technical Portal team.</span>
              </div>
            `
        : ''
      }

        <form id="bug-report-form">
          <div class="card-grid-2" style="margin-bottom: 12px;">
            <div class="field-group" style="margin-bottom: 0;">
              <label for="bug-name">Your Name</label>
              <input id="bug-name" class="text-input" type="text" value="${preName.replace(/"/g, '&quot;')}" placeholder="Your full name" required />
            </div>
            <div class="field-group" style="margin-bottom: 0;">
              <label for="bug-email">Campus Email / ID</label>
              <input id="bug-email" class="text-input" type="text" value="${preEmail.replace(/"/g, '&quot;')}" placeholder="name@vishnu.edu.in" required />
            </div>
          </div>

          <div class="field-group">
            <label for="bug-category">Where did it happen?</label>
            <select id="bug-category" class="text-input">
              <option>Payment / Razorpay Checkout</option>
              <option>Campus Wallet & Refunds</option>
              <option>Pickup QR & Live Order Status</option>
              <option>Login / Signup / OTP Email</option>
              <option>Menu / Cart / UI Display</option>
              <option>Other Technical Issue</option>
            </select>
          </div>

          <div class="field-group">
            <label for="bug-description">Describe the bug</label>
            <textarea id="bug-description" class="text-input" rows="3" placeholder="Explain what happened and any steps to reproduce it..." required></textarea>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
            <span style="font-size: 12px; color: var(--ink-muted);">View: ${state.view} · ${getDeviceLabel()}</span>
            <button type="submit" id="bug-submit-btn" class="btn btn-primary" ${isSubmittingSupport ? 'disabled' : ''}>
              ${isSubmittingSupport ? 'Submitting...' : 'Submit Bug Report'}
            </button>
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
  bugTicketId = '';
  supportSubmitError = '';
  isSubmittingSupport = false;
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
        <div class="qr-viewfinder" id="qr-viewfinder"></div>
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

  renderQrIntoElement(
    document.getElementById('qr-viewfinder'),
    JSON.stringify({ orderId: order.id, tokenId: order.id }),
    196
  );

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

function showRazorpayProcessingOverlay(
  title = 'Waiting for payment confirmation...',
  subtitle = 'Confirming payment status with the gateway'
) {
  const overlay = document.getElementById('wallet-processing-overlay');
  const content = document.getElementById('wallet-processing-content');
  if (!overlay || !content) return;
  overlay.classList.remove('is-transitioning-out');
  content.innerHTML = `
    <div class="glass-spinner-ring" aria-hidden="true"></div>
    <div class="glass-processing-badge">${ICONS.lock}<span>Waiting for Confirmation</span></div>
    <h3 style="margin: 0; font-size: 19px;">${title}</h3>
    <p style="margin: 0; font-size: 13px; color: var(--ink-secondary);">${subtitle}</p>
  `;
  overlay.classList.add('is-open');
  overlay.setAttribute('aria-hidden', 'false');
}

async function showPaymentConfirmedAndTransition({
  title = 'Payment Confirmed!',
  subtitle = '',
  navigateToOrders = false,
  newOrderId = ''
}) {
  const overlay = document.getElementById('wallet-processing-overlay');
  const content = document.getElementById('wallet-processing-content');
  if (overlay && content) {
    overlay.classList.remove('is-transitioning-out');
    content.innerHTML = `
      <div class="glass-confirmed-circle" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <path class="glass-confirmed-check-path" d="M20 6 9 17 4 12" />
        </svg>
      </div>
      <div class="glass-processing-badge is-confirmed">
        ${ICONS.check}<span>Payment Confirmed</span>
      </div>
      <h3 style="margin: 0; font-size: 20px; color: #065f46;">${title}</h3>
      <p style="margin: 0; font-size: 13px; color: var(--ink-secondary);">${subtitle}</p>
    `;
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');

    await new Promise((resolve) => setTimeout(resolve, 1350));

    overlay.classList.add('is-transitioning-out');
    if (navigateToOrders) {
      newlyConfirmedOrderId = newOrderId || '';
      navigate('orders');
      setTimeout(() => {
        newlyConfirmedOrderId = '';
      }, 2500);
    } else {
      render();
    }
    await new Promise((resolve) => setTimeout(resolve, 320));
    hideRazorpayProcessingOverlay();
  } else if (navigateToOrders) {
    newlyConfirmedOrderId = newOrderId || '';
    navigate('orders');
  } else {
    render();
  }
}

function hideRazorpayProcessingOverlay() {
  const overlay = document.getElementById('wallet-processing-overlay');
  if (!overlay) return;
  overlay.classList.remove('is-open', 'is-transitioning-out');
  overlay.setAttribute('aria-hidden', 'true');
}

function ensureRazorpayLoaded() {
  if (typeof window.Razorpay === 'function') {
    return Promise.resolve(window.Razorpay);
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => {
        if (typeof window.Razorpay === 'function') resolve(window.Razorpay);
        else reject(new Error('Razorpay Checkout SDK failed to initialize.'));
      });
      existing.addEventListener('error', () =>
        reject(new Error('Could not load Razorpay Checkout script. Check your network connection.'))
      );
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      if (typeof window.Razorpay === 'function') resolve(window.Razorpay);
      else reject(new Error('Razorpay Checkout SDK failed to initialize.'));
    };
    script.onerror = () =>
      reject(new Error('Could not load Razorpay Checkout script. Check your network connection.'));
    document.head.appendChild(script);
  });
}

async function launchRazorpayCheckout({
  purpose,
  amount,
  uid,
  campusId,
  email,
  name,
  orderDraft = null
}) {
  const createRes = await fetch(`${API_BASE_URL}/api/create-razorpay-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      purpose,
      amount,
      uid,
      campusId,
      email,
      name,
      ...(orderDraft ? { orderId: orderDraft.id, orderDraft } : {})
    })
  });

  const orderData = await createRes.json().catch(() => ({}));
  if (!createRes.ok || !orderData.ok || !orderData.razorpayOrderId || !orderData.keyId) {
    throw new Error(orderData.error || 'Could not create Razorpay order.');
  }

  const RazorpayCtor = await ensureRazorpayLoaded();

  const isWalletTopUp = purpose === 'wallet_topup';
  const rzp = new RazorpayCtor({
    key: orderData.keyId,
    amount: orderData.amountPaise,
    currency: orderData.currency || 'INR',
    name: 'Canoe and Cuisine · SVES',
    description: isWalletTopUp
      ? 'Campus Wallet Top-Up'
      : `Order #${orderDraft.id} · ${orderDraft.counter}`,
    image: './assets/vishnu-logo.png',
    order_id: orderData.razorpayOrderId,
    prefill: {
      name: name || 'Campus User',
      email: email || ''
    },
    notes: {
      purpose,
      uid,
      campusId: campusId || 'CAMPUS',
      ...(orderDraft ? { canteenOrderId: orderDraft.id } : {})
    },
    theme: {
      color: '#d97706'
    },
    modal: {
      ondismiss: () => {
        if (!isVerifyingRazorpay) {
          showToast('Razorpay payment cancelled.');
        }
      }
    },
    handler: async (response) => {
      if (isVerifyingRazorpay) return;
      isVerifyingRazorpay = true;
      const startedAt = Date.now();
      showRazorpayProcessingOverlay(
        'Waiting for payment confirmation...',
        isWalletTopUp
          ? `Verifying Razorpay recharge (${formatMoney(amount)}) for Campus Wallet`
          : `Verifying payment for Order #${orderDraft.id}`
      );

      try {
        const verifyRes = await fetch(`${API_BASE_URL}/api/verify-razorpay-payment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            purpose,
            uid,
            amount,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            ...(orderDraft ? { orderDraft } : {})
          })
        });

        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !verifyData.ok || !verifyData.verified) {
          throw new Error(verifyData.error || 'Razorpay payment verification failed.');
        }

        const elapsed = Date.now() - startedAt;
        if (elapsed < 650) {
          await new Promise((resolve) => setTimeout(resolve, 650 - elapsed));
        }

        if (isWalletTopUp) {
          let updatedBalance =
            typeof verifyData.newBalance === 'number'
              ? verifyData.newBalance
              : (state.user ? state.user.balance : 0) + amount;

          if (isFirebaseConfigured() && db && auth && auth.currentUser) {
            try {
              const freshSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
              if (freshSnap.exists() && typeof freshSnap.data().balance === 'number') {
                updatedBalance = freshSnap.data().balance;
              }
            } catch { }
          }

          if (state.user && getActiveUserUid() === uid) {
            state.user.balance = updatedBalance;
          }
          if (verifyData.transaction) {
            state.walletTransactions = [
              verifyData.transaction,
              ...(state.walletTransactions || []).filter(
                (t) => t.id !== verifyData.transaction.id
              )
            ];
          }
          saveState();
          await showPaymentConfirmedAndTransition({
            title: 'Payment Confirmed!',
            subtitle: `${formatMoney(amount)} added to Campus Wallet! New Balance: ${formatMoney(updatedBalance)}`,
            navigateToOrders: false
          });
          showToast(
            `${formatMoney(amount)} added to Campus Wallet! (${verifyData.paymentId})`
          );
          return;
        }

        const paidOrder = verifyData.order || {
          ...orderDraft,
          status: 'Order Confirmed',
          razorpayPaymentId: verifyData.paymentId || response.razorpay_payment_id,
          transactionId: verifyData.paymentId || response.razorpay_payment_id,
          paymentMethod: 'razorpay',
          paymentDetails: verifyData.paymentMethod || 'Razorpay'
        };

        const activeUid = paidOrder.uid || getActiveUserUid();
        state.orders = [
          paidOrder,
          ...state.orders.filter((o) => o && o.uid === activeUid && o.id !== paidOrder.id)
        ];
        state.cart = {};
        saveState();
        await showPaymentConfirmedAndTransition({
          title: 'Payment Confirmed!',
          subtitle: `Order #${paidOrder.id} · ${paidOrder.transactionId} · Taking you to Orders...`,
          navigateToOrders: true,
          newOrderId: paidOrder.id
        });
        showToast(
          `Order #${paidOrder.id} confirmed! Payment ID: ${paidOrder.transactionId}`
        );
      } catch (err) {
        console.error('Razorpay verification failed:', err);
        hideRazorpayProcessingOverlay();
        const msg = err && err.message ? err.message : 'Payment verification failed.';
        if (isWalletTopUp) {
          walletTopUpError = msg;
          if (state.view === 'login') renderMain();
        }
        showToast(msg);
      } finally {
        isVerifyingRazorpay = false;
      }
    }
  });

  rzp.on('payment.failed', (resp) => {
    const desc =
      (resp && resp.error && (resp.error.description || resp.error.reason)) ||
      'Razorpay payment failed. Please try again.';
    console.warn('Razorpay payment.failed:', resp && resp.error ? resp.error : resp);
    if (isWalletTopUp) {
      walletTopUpError = desc;
      if (state.view === 'login') renderMain();
    }
    showToast(desc);
  });

  rzp.open();
}

async function placePrepaidOrder() {
  const items = getCartItems();
  if (!items.length || isProcessingPayment) return;
  const blocked = items.find((item) => !getDishAvailability(item.id).isBookable);
  if (blocked) {
    showToast(`${blocked.name}: ${getDishAvailability(blocked.id).badgeLabel}. Remove it from tray first.`);
    if (trayOpen) renderTray();
    return;
  }
  if (!state.user || (isFirebaseConfigured() && !isUserAuthenticated())) {
    showToast('Please log in to pay and schedule your order.');
    closeTray();
    navigate('login');
    return;
  }
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const activePayMethod = state.paymentMethod === 'wallet' ? 'wallet' : 'razorpay';

  if (activePayMethod === 'wallet' && state.user.balance < total) {
    showToast('Insufficient wallet balance. Add money to Wallet or pay via Razorpay.');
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

  const approxPrepMinutes = Math.max(
    1,
    Math.min(120, Math.round(Number(estimate.waitMinutes) || 15))
  );
  const estimatedReadyAt =
    Number(estimate.arrivalMs) || Date.now() + approxPrepMinutes * 60000;

  const orderDraft = {
    id: token,
    uid: firebaseUid,
    userId: firebaseUid,
    studentName: state.user.name || 'Campus Student',
    campusId: state.user.campusId,
    createdAt: Date.now(),
    arrivalTimeMs: estimatedReadyAt,
    waitMinutes: approxPrepMinutes,
    approxPrepMinutes,
    estimatedReadyAt,
    prepTimeUpdatedAt: null,
    readyAt: null,
    slotLabel: estimate.slotLabel,
    counter,
    status: 'Order Confirmed',
    approvedAt: null,
    paymentMethod: activePayMethod,
    paymentDetails: activePayMethod === 'wallet' ? 'Campus Wallet' : 'Razorpay',
    razorpayPaymentId: null,
    transactionId:
      activePayMethod === 'wallet'
        ? `WALLET-${Math.floor(100000 + Math.random() * 899999)}`
        : `PAY-${Math.floor(100000 + Math.random() * 899999)}`,
    refundId: null,
    refundStatus: 'none',
    cancelReason: null,
    refundedAt: null,
    refundAmount: null,
    total,
    totalAmount: total,
    items: items.map((i) => ({ name: i.name, qty: i.qty, price: i.price }))
  };

  if (activePayMethod === 'razorpay') {
    try {
      await launchRazorpayCheckout({
        purpose: 'order',
        amount: total,
        uid: firebaseUid,
        campusId: state.user.campusId,
        email: state.user.email,
        name: state.user.name,
        orderDraft
      });
      closeTray();
    } catch (err) {
      console.error('Failed to launch Razorpay order checkout:', err);
      showToast(err && err.message ? err.message : 'Could not open Razorpay checkout.');
    } finally {
      isProcessingPayment = false;
      if (trayOpen) renderTray();
    }
    return;
  }

  // Campus Wallet payment
  const walletPayStart = Date.now();
  closeTray();
  showRazorpayProcessingOverlay(
    'Waiting for payment confirmation...',
    `Confirming Campus Wallet payment for Order #${token}`
  );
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

  const walletElapsed = Date.now() - walletPayStart;
  if (walletElapsed < 650) {
    await new Promise((resolve) => setTimeout(resolve, 650 - walletElapsed));
  }

  const activeUid = orderDraft.uid || getActiveUserUid();
  state.orders = [
    orderDraft,
    ...state.orders.filter((o) => o && o.uid === activeUid && o.id !== orderDraft.id)
  ];
  state.cart = {};
  isProcessingPayment = false;
  saveState();
  await showPaymentConfirmedAndTransition({
    title: 'Payment Confirmed!',
    subtitle: `Order #${token} paid via Campus Wallet · Taking you to Orders...`,
    navigateToOrders: true,
    newOrderId: token
  });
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

  const dietFilterBtn = e.target.closest('[data-diet-filter]');
  if (dietFilterBtn) {
    state.dietFilter = dietFilterBtn.dataset.dietFilter || 'all';
    saveState();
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
        campusId: signupPending.campusId,
        role: signupPending.role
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
    const signingOutUid = getActiveUserUid() || (state.user && state.user.uid) || '';
    clearStoredSessionToken(signingOutUid);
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
  if (e.target.closest('#login-form, #signup-form, #signup-otp-form, #forgot-request-form, #forgot-reset-form')) {
    if (e.target.id === 'login-email') {
      loginEmailDraft = e.target.value;
    } else if (e.target.id === 'forgot-identifier') {
      forgotEmailDraft = e.target.value;
    } else if (e.target.id === 'signup-college-id') {
      signupDraft.campusId = e.target.value;
    } else if (e.target.id === 'signup-name') {
      signupDraft.name = e.target.value;
    } else if (e.target.id === 'signup-email') {
      signupDraft.email = e.target.value;
    }
    if (authError || authNotFoundId) {
      authError = '';
      authNotFoundId = '';
      document.querySelectorAll('.login-form-side .auth-alert.error').forEach((el) => el.remove());
    }
  }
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
    isAuthSubmitting = true;
    isClaimingLoginSession = true;
    authError = '';
    authNotFoundId = '';

    try {
      const emailEl = document.getElementById('login-email');
      const passwordEl = document.getElementById('login-password');
      const email = String(emailEl ? emailEl.value : '').trim().toLowerCase();
      const password = String(passwordEl ? passwordEl.value : '');
      loginEmailDraft = emailEl ? emailEl.value : email;

      if (!isValidCampusEmail(email)) {
        authError = 'Only @vishnu.edu.in campus email addresses are allowed to sign in.';
        return;
      }

      if (!isFirebaseConfigured() || !auth) {
        authError = 'Firebase Authentication is not configured.';
        return;
      }

      renderMain();
      const credential = await signInWithEmailAndPassword(auth, email, password);
      await claimSingleDeviceSession(credential.user.uid).catch((sessionErr) => {
        console.warn('Could not claim single-device session:', sessionErr);
      });
      await syncUserProfileFromFirestore(credential.user);
      if (state.user) {
        loginEmailDraft = '';
        showToast(`Signed in as ${state.user.name}`);
        navigate('menu');
      }
    } catch (err) {
      authError = formatFirebaseError(err, 'Unable to sign in.');
    } finally {
      isAuthSubmitting = false;
      isClaimingLoginSession = false;
      if (state.view === 'login' && !state.user) {
        renderMain();
      }
    }
  } else if (e.target.id === 'signup-form') {
    e.preventDefault();
    if (isAuthSubmitting) return;
    isAuthSubmitting = true;
    authError = '';
    try {
      const collegeIdEl = document.getElementById('signup-college-id');
      const fullNameEl = document.getElementById('signup-name');
      const emailEl = document.getElementById('signup-email');
      const collegeId = String(collegeIdEl ? collegeIdEl.value : '').trim().toUpperCase();
      const fullName = String(fullNameEl ? fullNameEl.value : '').trim();
      const email = String(emailEl ? emailEl.value : '').trim().toLowerCase();
      const password = String(document.getElementById('signup-password')?.value || '');
      const confirm = String(document.getElementById('signup-confirm')?.value || '');

      signupDraft = {
        campusId: collegeIdEl ? collegeIdEl.value : collegeId,
        name: fullNameEl ? fullNameEl.value : fullName,
        email: emailEl ? emailEl.value : email
      };

      if (!/^[A-Za-z0-9-]{2,32}$/.test(collegeId)) {
        authError = 'College ID must be 2–32 characters using only letters, numbers, or hyphens.';
        return;
      }

      if (!isValidCampusEmail(email)) {
        authError = 'Sign-up is restricted to @vishnu.edu.in campus email addresses.';
        return;
      }

      if (!isValidRoleRegistrationEmail(email, signupRole)) {
        authError = 'Please enter a valid @vishnu.edu.in campus email address for the selected role.';
        return;
      }

      const passwordError = validateStrongPassword(password);
      if (passwordError) {
        authError = passwordError;
        return;
      }

      if (password !== confirm) {
        authError = 'Passwords do not match. Please re-enter.';
        return;
      }

      signupPending = {
        campusId: collegeId,
        name: fullName,
        role: signupRole,
        email,
        password,
        balance: 0
      };
      signupStep = 2;
      renderMain();
      await dispatchSignupOtpEmail({
        email,
        name: fullName,
        campusId: collegeId,
        role: signupRole
      });
    } catch (err) {
      authError = formatFirebaseError(err, 'Unable to start sign-up verification.');
    } finally {
      isAuthSubmitting = false;
      if (state.view === 'signup') renderMain();
    }
  } else if (e.target.id === 'signup-otp-form') {
    e.preventDefault();
    if (isAuthSubmitting) return;
    isAuthSubmitting = true;
    isSyncingAuthSignup = true;
    authError = '';

    try {
      if (!signupPending) {
        signupStep = 1;
        return;
      }

      const otp = String(document.getElementById('signup-otp-input')?.value || '').trim();
      if (!/^\d{6}$/.test(otp)) {
        authError = 'Please enter the 6-digit OTP sent to your verification email.';
        return;
      }

      if (!isValidCampusEmail(signupPending.email)) {
        authError = 'Sign-up is restricted to @vishnu.edu.in campus email addresses.';
        signupStep = 1;
        return;
      }

      if (!isValidRoleRegistrationEmail(signupPending.email, signupPending.role)) {
        authError = 'Please enter a valid @vishnu.edu.in campus email address for the selected role.';
        signupStep = 1;
        return;
      }

      if (!isFirebaseConfigured() || !auth || !db) {
        authError = 'Firebase Authentication and Firestore must be configured to activate accounts.';
        return;
      }

      const pendingUser = {
        ...signupPending,
        email: String(signupPending.email || '').trim().toLowerCase()
      };
      renderMain();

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
      signupDraft = { campusId: '', name: '', email: '' };
      signupStep = 1;
      signupPending = null;
      signupOtpDelivery = '';
      saveState();
      await claimSingleDeviceSession(credential.user.uid).catch((sessionErr) => {
        console.warn('Could not claim signup device session:', sessionErr);
      });
      subscribeToUserSession(credential.user.uid);
      subscribeToUserProfile(credential.user.uid);
      subscribeToUserOrders(credential.user.uid);
      syncWalletHistory(credential.user.uid);
      showToast(`Verified! Account activated for ${pendingUser.campusId}.`);
      navigate('menu');
    } catch (err) {
      console.error('Firebase signup failed:', err);
      authError = formatFirebaseError(err, 'Unable to create Firebase account.');
    } finally {
      isAuthSubmitting = false;
      isSyncingAuthSignup = false;
      if (state.view === 'signup' && !state.user) renderMain();
    }
  } else if (e.target.id === 'forgot-request-form') {
    e.preventDefault();
    if (isAuthSubmitting) return;
    isAuthSubmitting = true;
    authError = '';

    try {
      const targetEmailEl = document.getElementById('forgot-identifier');
      const targetEmail = String(targetEmailEl ? targetEmailEl.value : '').trim().toLowerCase();
      forgotEmailDraft = targetEmailEl ? targetEmailEl.value : targetEmail;

      if (!isValidCampusEmail(targetEmail)) {
        authError = 'Password recovery is restricted to @vishnu.edu.in campus email addresses.';
        return;
      }

      if (!isFirebaseConfigured() || !auth) {
        authError = 'Firebase Authentication is not configured.';
        return;
      }

      renderMain();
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
      forgotEmailDraft = '';
      forgotStep = 2;
      showToast(`Reset link sent to ${targetEmail} — check your inbox & spam folder (5 min expiry)`);
    } catch (err) {
      console.error('Campus Canteen password reset request failed:', err);
      authError = err?.message
        ? `Could not reach the password reset server: ${err.message}`
        : 'Unable to send password reset email.';
    } finally {
      isAuthSubmitting = false;
      if (state.view === 'forgot') renderMain();
    }
  } else if (e.target.id === 'forgot-reset-form') {
    e.preventDefault();
    if (isAuthSubmitting) return;
    isAuthSubmitting = true;
    authError = '';

    try {
      const newPassword = String(document.getElementById('forgot-new-password')?.value || '');
      const confirmPassword = String(document.getElementById('forgot-confirm-password')?.value || '');

      const pwError = validateStrongPassword(newPassword);
      if (pwError) {
        authError = pwError;
        return;
      }

      if (newPassword !== confirmPassword) {
        authError = 'Passwords do not match. Please re-enter.';
        return;
      }

      renderMain();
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
  } else if (e.target.id === 'contact-inquiry-form') {
    e.preventDefault();
    if (isSubmittingSupport) return;
    isSubmittingSupport = true;
    supportSubmitError = '';
    const submitBtn = document.getElementById('contact-submit-btn');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending...';
    }
    try {
      const name = String(document.getElementById('contact-name')?.value || '').trim().slice(0, 100);
      const email = String(document.getElementById('contact-email')?.value || '').trim().slice(0, 120);
      const topic = String(document.getElementById('contact-topic')?.value || 'Order & Pickup Support').trim().slice(0, 100);
      const message = String(document.getElementById('contact-message')?.value || '').trim().slice(0, 1500);
      const ticketId = `INQ-${Math.floor(1000 + Math.random() * 8999)}`;
      if (isFirebaseConfigured() && db) {
        await setDoc(doc(db, 'complaints', ticketId), {
          id: ticketId,
          name,
          email,
          topic,
          message,
          status: 'Open',
          uid: getActiveUserUid() || null,
          createdAt: Date.now(),
          resolvedAt: null
        });
      }
      contactTicketId = ticketId;
      showToast(`Complaint ${ticketId} sent to Canteen Portal!`);
    } catch (err) {
      console.error('Failed to submit complaint:', err);
      supportSubmitError = formatFirebaseError(err, 'Could not submit inquiry right now. Please try again.');
    } finally {
      isSubmittingSupport = false;
      openInfoModal('contact');
    }
  } else if (e.target.id === 'bug-report-form') {
    e.preventDefault();
    if (isSubmittingSupport) return;
    isSubmittingSupport = true;
    supportSubmitError = '';
    const submitBtn = document.getElementById('bug-submit-btn');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting...';
    }
    try {
      const name = String(document.getElementById('bug-name')?.value || '').trim().slice(0, 100);
      const email = String(document.getElementById('bug-email')?.value || '').trim().slice(0, 120);
      const category = String(document.getElementById('bug-category')?.value || 'Other Technical Issue').trim().slice(0, 100);
      const description = String(document.getElementById('bug-description')?.value || '').trim().slice(0, 2000);
      const bugId = `BUG-${Math.floor(1000 + Math.random() * 8999)}`;
      if (isFirebaseConfigured() && db) {
        await setDoc(doc(db, 'bug_reports', bugId), {
          id: bugId,
          name,
          email,
          category,
          page: String(state.view || 'welcome').slice(0, 80),
          device: getDeviceLabel().slice(0, 120),
          description,
          status: 'Open',
          uid: getActiveUserUid() || null,
          createdAt: Date.now(),
          resolvedAt: null
        });
      }
      bugTicketId = bugId;
      showToast(`Bug report ${bugId} submitted!`);
    } catch (err) {
      console.error('Failed to submit bug report:', err);
      supportSubmitError = formatFirebaseError(err, 'Could not submit bug report right now. Please try again.');
    } finally {
      isSubmittingSupport = false;
      openInfoModal('bug');
    }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (activeDishModalId) closeDishModal();
    if (activeInfoTopic) closeInfoModal();
    if (activeQrOrderId) closeQrModal();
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
subscribeToKitchenSettings();
subscribeToMenuAvailability();
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(updateNavGlider);
}

if (isFirebaseConfigured() && auth) {
  onAuthStateChanged(auth, async (firebaseUser) => {
    if (isSyncingAuthSignup || isClaimingLoginSession) return;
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
      const prevUid = state.user && state.user.uid ? state.user.uid : '';
      clearStoredSessionToken(prevUid);
      state.user = null;
      resetUserScopedSession({ preserveCart: false });
      saveState();
      render();
    }
  });
}
