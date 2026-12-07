const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { initializeApp, getApps, cert, applicationDefault } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;

// Load local .env variables when running locally (keeps secrets out of git)
(function loadLocalEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
})();

// ============================================================================
// Firebase Admin SDK Initialization (Firestore Wallet Balance Increments)
// ============================================================================
let adminDb = null;
try {
  if (!getApps().length) {
    const credPath =
      process.env.GOOGLE_APPLICATION_CREDENTIALS || path.join(ROOT, 'serviceAccountKey.json');
    if (fs.existsSync(credPath)) {
      const serviceAccount = JSON.parse(fs.readFileSync(credPath, 'utf8'));
      initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id || 'sves-canoe-cuisine-app'
      });
    } else {
      initializeApp({
        credential: applicationDefault(),
        projectId: 'sves-canoe-cuisine-app'
      });
    }
  }
  adminDb = getFirestore();
} catch (err) {
  console.warn('[Firebase Admin] Disabled:', err && err.message ? err.message : err);
  adminDb = null;
}

// ============================================================================
// Nodemailer Gmail SMTP Configuration for Registration OTP Delivery
// ----------------------------------------------------------------------------
// Set SMTP_USER (your Gmail address) and SMTP_PASS (Gmail App Password).
// ============================================================================
const nodemailer = require('nodemailer');

const SMTP_CONFIG = {
  user: process.env.SMTP_USER || '',
  pass: process.env.SMTP_PASS || ''
};

function isSmtpConfigured() {
  return Boolean(SMTP_CONFIG.user) && Boolean(SMTP_CONFIG.pass);
}

function createGmailTransporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: SMTP_CONFIG.user,
      pass: SMTP_CONFIG.pass
    }
  });
}

// ============================================================================
// ZuelPay REST API Configuration (NPCI UPI Deep Link, Dynamic QR & Card)
// ----------------------------------------------------------------------------
// Uses ZuelPay Token + Client Secret (overrideable via ZUELPAY_TOKEN,
// ZUELPAY_CLIENT_SECRET, and ZUELPAY_API_URL environment variables).
// ============================================================================
const ZUELPAY_CONFIG = {
  apiUrl: process.env.ZUELPAY_API_URL || 'https://api.zuelpay.in/v2/upi/collect',
  token: process.env.ZUELPAY_TOKEN || '',
  clientSecret: process.env.ZUELPAY_CLIENT_SECRET || '',
  merchantVpa: process.env.ZUELPAY_MERCHANT_VPA || 'svescanteen@zuelpay',
  callbackBaseUrl: process.env.APP_BASE_URL || `http://127.0.0.1:${PORT}`
};

// In-memory store tracking ZuelPay checkout & wallet top-up sessions
const zuelpaySessions = new Map();
const walletTopupSessions = new Map();

function isZuelPayConfigured() {
  return Boolean(ZUELPAY_CONFIG.token) && Boolean(ZUELPAY_CONFIG.clientSecret);
}

function buildZuelPayChecksum(payloadObj) {
  return crypto
    .createHmac('sha256', ZUELPAY_CONFIG.clientSecret)
    .update(JSON.stringify(payloadObj))
    .digest('hex');
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendRegistrationOtpEmail({ to, name, campusId, otp }) {
  const recipient = String(to || '').trim();
  if (!recipient) {
    throw new Error('Recipient email address is required.');
  }

  if (!isSmtpConfigured()) {
    console.log(
      `[Gmail SMTP Placeholder] Set SMTP_USER & SMTP_PASS to send live email | To: ${recipient} | Name: ${name || 'Student'} | ID: ${campusId} | OTP: ${otp}`
    );
    return {
      ok: true,
      mode: 'placeholder',
      to: recipient,
      message: `SMTP_USER / SMTP_PASS not set; OTP for ${recipient} logged on server.`
    };
  }

  const safeName = escapeHtml(name || campusId || 'Campus Member');
  const safeCampusId = escapeHtml(campusId || 'N/A');
  const safeOtp = escapeHtml(otp);

  const transporter = createGmailTransporter();
  const info = await transporter.sendMail({
    from: `"Canoe and Cuisine · SVES" <${SMTP_CONFIG.user}>`,
    to: recipient,
    subject: `Your Canoe and Cuisine Verification OTP: ${otp}`,
    text: `Hello ${name || campusId || 'Campus Member'},\n\nYour 6-digit registration verification OTP for College ID ${campusId} is: ${otp}\n\nThis code is valid for your current sign-up session.\n\n— Canoe and Cuisine, Sri Vishnu Educational Society`,
    html: `
      <div style="font-family: Inter, Arial, sans-serif; color: #0f172a; line-height: 1.5;">
        <h2 style="margin-bottom: 8px;">Canoe and Cuisine — Campus Verification</h2>
        <p>Hello <strong>${safeName}</strong>,</p>
        <p>Use the 6-digit OTP below to verify College ID <strong>${safeCampusId}</strong> and activate your ₹500 starter wallet:</p>
        <p style="font-size: 28px; font-weight: 700; letter-spacing: 6px; margin: 18px 0;">${safeOtp}</p>
        <p style="color: #475569; font-size: 13px;">Sri Vishnu Educational Society · Lake View Canteen</p>
      </div>
    `
  });

  return {
    ok: true,
    mode: 'smtp',
    messageId: info && info.messageId ? info.messageId : null,
    to: recipient,
    message: `Verification OTP email sent to ${recipient} via Gmail SMTP.`
  };
}

function buildUpiDeepLink({ orderId, amount, upiApp }) {
  const params = new URLSearchParams({
    pa: ZUELPAY_CONFIG.merchantVpa,
    pn: 'Canoe and Cuisine SVES',
    tr: orderId,
    tn: `Campus Canteen Order ${orderId}`,
    am: Number(amount).toFixed(2),
    cu: 'INR'
  });
  const baseUri = `upi://pay?${params.toString()}`;
  const schemeMap = {
    GPay: 'tez://upi/pay?',
    PhonePe: 'phonepe://pay?',
    Paytm: 'paytmmp://pay?',
    BHIM: 'bhim://pay?'
  };
  return {
    upiDeepLink: baseUri,
    appIntentUrl: schemeMap[upiApp] ? `${schemeMap[upiApp]}${params.toString()}` : baseUri
  };
}

async function initiateZuelPayCheckout({
  orderId,
  amount,
  paymentMethod,
  upiApp,
  upiId,
  customer,
  items,
  slotLabel,
  counter
}) {
  const sessionId = `ZP-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
  const { upiDeepLink, appIntentUrl } = buildUpiDeepLink({ orderId, amount, upiApp });
  const callbackUrl = `${ZUELPAY_CONFIG.callbackBaseUrl}/api/zuelpay-callback`;

  const requestBody = {
    merchantOrderId: orderId,
    orderId,
    sessionId,
    amount: Number(amount),
    currency: 'INR',
    paymentMode: paymentMethod === 'card' ? 'CARD' : 'UPI_INTENT',
    upiApp: upiApp || 'UPI',
    customerVpa: upiId || undefined,
    callbackUrl,
    customer: {
      uid: customer && customer.uid ? String(customer.uid) : '',
      campusId: customer && customer.campusId ? String(customer.campusId) : '',
      name: customer && customer.name ? String(customer.name) : 'Campus User',
      email: customer && customer.email ? String(customer.email) : ''
    },
    metadata: {
      slotLabel: slotLabel || '',
      counter: counter || '',
      itemCount: Array.isArray(items) ? items.length : 0
    }
  };

  if (isZuelPayConfigured()) {
    const checkSum = buildZuelPayChecksum(requestBody);
    try {
      const response = await fetch(ZUELPAY_CONFIG.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Token: ZUELPAY_CONFIG.token,
          'Client-Secret': ZUELPAY_CONFIG.clientSecret,
          checkSum,
          Authorization: `Bearer ${ZUELPAY_CONFIG.token}`
        },
        body: JSON.stringify(requestBody)
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const gatewayData = data.data && typeof data.data === 'object' ? data.data : data;
        const session = {
          ok: true,
          mode: 'zuelpay',
          sessionId: gatewayData.sessionId || gatewayData.txnId || gatewayData.transactionId || sessionId,
          orderId,
          amount: Number(amount),
          currency: 'INR',
          paymentMethod,
          upiApp: upiApp || 'UPI',
          merchantVpa: gatewayData.merchantVpa || ZUELPAY_CONFIG.merchantVpa,
          upiDeepLink: gatewayData.upiDeepLink || gatewayData.intentUrl || gatewayData.upi_link || upiDeepLink,
          appIntentUrl: gatewayData.appIntentUrl || gatewayData.intentUrl || appIntentUrl,
          qrPayload: gatewayData.qrPayload || gatewayData.qrString || gatewayData.upiDeepLink || upiDeepLink,
          qrImageUrl: gatewayData.qrImageUrl || gatewayData.qrCode || null,
          checkoutUrl: gatewayData.checkoutUrl || gatewayData.paymentUrl || null,
          callbackStatus: gatewayData.callbackStatus || gatewayData.status || 'PENDING',
          transactionId: gatewayData.transactionId || gatewayData.txnId || null,
          gatewayResponse: data,
          createdAt: Date.now()
        };
        zuelpaySessions.set(session.sessionId, session);
        return session;
      }

      const upstreamError = data.message || data.error || `ZuelPay HTTP ${response.status}`;
      console.warn(`[ZuelPay Gateway Fallback] ${upstreamError} (${ZUELPAY_CONFIG.apiUrl})`);
      const fallbackSession = {
        ok: true,
        mode: 'zuelpay-fallback',
        upstreamError,
        sessionId,
        orderId,
        amount: Number(amount),
        currency: 'INR',
        paymentMethod,
        upiApp: upiApp || 'UPI',
        merchantVpa: ZUELPAY_CONFIG.merchantVpa,
        upiDeepLink,
        appIntentUrl,
        qrPayload: upiDeepLink,
        qrImageUrl: null,
        checkoutUrl: null,
        callbackStatus: 'PENDING',
        transactionId: null,
        createdAt: Date.now()
      };
      zuelpaySessions.set(sessionId, fallbackSession);
      return fallbackSession;
    } catch (err) {
      const upstreamError = err && err.message ? err.message : 'Network error reaching ZuelPay';
      console.warn(`[ZuelPay Gateway Fallback] ${upstreamError}`);
      const fallbackSession = {
        ok: true,
        mode: 'zuelpay-fallback',
        upstreamError,
        sessionId,
        orderId,
        amount: Number(amount),
        currency: 'INR',
        paymentMethod,
        upiApp: upiApp || 'UPI',
        merchantVpa: ZUELPAY_CONFIG.merchantVpa,
        upiDeepLink,
        appIntentUrl,
        qrPayload: upiDeepLink,
        qrImageUrl: null,
        checkoutUrl: null,
        callbackStatus: 'PENDING',
        transactionId: null,
        createdAt: Date.now()
      };
      zuelpaySessions.set(sessionId, fallbackSession);
      return fallbackSession;
    }
  }

  // Fallback when ZuelPay credentials are absent
  const sandboxSession = {
    ok: true,
    mode: 'sandbox',
    sessionId,
    orderId,
    amount: Number(amount),
    currency: 'INR',
    paymentMethod,
    upiApp: upiApp || 'UPI',
    merchantVpa: ZUELPAY_CONFIG.merchantVpa,
    upiDeepLink,
    appIntentUrl,
    qrPayload: upiDeepLink,
    qrImageUrl: null,
    checkoutUrl: null,
    callbackStatus: 'PENDING',
    transactionId: null,
    createdAt: Date.now()
  };
  zuelpaySessions.set(sessionId, sandboxSession);
  return sandboxSession;
}

async function initiateWalletTopup({ uid, amount, campusId, email, name, upiApp }) {
  const sessionId = `ZP-TOPUP-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
  const transactionId = `ZP-WLT-${Date.now().toString(36).toUpperCase()}`;
  const { upiDeepLink } = buildUpiDeepLink({ orderId: sessionId, amount, upiApp });
  const webhookUrl = `${ZUELPAY_CONFIG.callbackBaseUrl}/api/zuelpay-webhook`;

  const requestBody = {
    merchantOrderId: sessionId,
    sessionId,
    transactionType: 'WALLET_TOPUP',
    amount: Number(amount),
    currency: 'INR',
    paymentMode: 'UPI_INTENT',
    upiApp: upiApp || 'UPI',
    callbackUrl: webhookUrl,
    customer: {
      uid: String(uid),
      campusId: campusId ? String(campusId) : '',
      name: name ? String(name) : 'Campus User',
      email: email ? String(email) : ''
    }
  };

  let mode = 'zuelpay-simulated';
  let gatewayResponse = null;

  if (isZuelPayConfigured()) {
    const checkSum = buildZuelPayChecksum(requestBody);
    try {
      const response = await fetch(ZUELPAY_CONFIG.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Token: ZUELPAY_CONFIG.token,
          'Client-Secret': ZUELPAY_CONFIG.clientSecret,
          checkSum,
          Authorization: `Bearer ${ZUELPAY_CONFIG.token}`
        },
        body: JSON.stringify(requestBody)
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        mode = 'zuelpay';
        gatewayResponse = data;
      } else {
        console.warn(
          `[ZuelPay TopUp Simulated] Upstream returned HTTP ${response.status} for ${sessionId}`
        );
      }
    } catch (err) {
      console.warn(
        `[ZuelPay TopUp Simulated] Upstream unreachable (${err && err.message ? err.message : 'error'})`
      );
    }
  }

  const topupSession = {
    ok: true,
    mode,
    sessionId,
    transactionId,
    uid: String(uid),
    amount: Number(amount),
    currency: 'INR',
    status: 'PROCESSING',
    merchantVpa: ZUELPAY_CONFIG.merchantVpa,
    upiDeepLink,
    gatewayResponse,
    createdAt: Date.now()
  };
  walletTopupSessions.set(sessionId, topupSession);
  return topupSession;
}

function readJsonBody(req, maxBytes = 32768) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

const sendOtpHandler = require('./api/send-otp');
const zuelpayInitiateHandler = require('./api/zuelpay-initiate');

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const urlPath = parsedUrl.pathname;

  if (urlPath === '/api/send-otp') {
    return sendOtpHandler(req, res);
  }

  if (urlPath === '/api/zuelpay-initiate') {
    return zuelpayInitiateHandler(req, res);
  }

  if (req.method === 'POST' && urlPath === '/api/send-registration-otp') {
    try {
      const { email, name, campusId, otp } = await readJsonBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !otp || !/^\d{6}$/.test(String(otp))) {
        sendJson(res, 400, { ok: false, error: 'Valid email and 6-digit OTP are required.' });
        return;
      }
      if (!/^[a-z0-9._%+-]+@vishnu\.edu\.in$/i.test(cleanEmail)) {
        sendJson(res, 400, {
          ok: false,
          error: 'Registration is restricted to @vishnu.edu.in campus email addresses.'
        });
        return;
      }
      const result = await sendRegistrationOtpEmail({
        to: cleanEmail,
        name: name ? String(name).trim() : '',
        campusId: campusId ? String(campusId).trim() : '',
        otp: String(otp)
      });
      sendJson(res, 200, result);
    } catch (err) {
      console.error('Failed to handle /api/send-registration-otp:', err);
      sendJson(res, 500, { ok: false, error: err.message || 'Failed to send OTP email.' });
    }
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/zuelpay-initiate-legacy') {
    try {
      const body = await readJsonBody(req);
      const orderId = String(body.orderId || '').trim();
      const amount = Number(body.amount !== undefined ? body.amount : body.total);
      const paymentMethod = body.paymentMethod === 'card' ? 'card' : 'upi';

      if (!orderId || !Number.isFinite(amount) || amount <= 0) {
        sendJson(res, 400, { ok: false, error: 'Valid orderId and positive amount are required.' });
        return;
      }

      const session = await initiateZuelPayCheckout({
        orderId,
        amount,
        paymentMethod,
        upiApp: body.upiApp ? String(body.upiApp) : 'UPI',
        upiId: body.upiId ? String(body.upiId).trim() : '',
        customer: body.customer || {},
        items: body.items || [],
        slotLabel: body.slotLabel || '',
        counter: body.counter || ''
      });
      sendJson(res, 200, session);
    } catch (err) {
      console.error('Failed to handle /api/zuelpay-initiate:', err);
      sendJson(res, 500, { ok: false, error: err.message || 'Failed to initiate ZuelPay session.' });
    }
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/zuelpay-callback') {
    try {
      const payload = await readJsonBody(req);
      const sessionId = String(payload.sessionId || '').trim();
      if (!sessionId) {
        sendJson(res, 400, { ok: false, error: 'sessionId is required.' });
        return;
      }

      const existing = zuelpaySessions.get(sessionId);
      const status = String(payload.status || 'PAID').toUpperCase();
      const transactionId =
        String(payload.transactionId || '').trim() ||
        `ZP-TXN-${Date.now().toString(36).toUpperCase()}`;

      const updated = {
        ...(existing || { sessionId, orderId: payload.orderId || '' }),
        callbackStatus: status,
        transactionId,
        paidAt: Date.now()
      };
      zuelpaySessions.set(sessionId, updated);

      sendJson(res, 200, {
        ok: true,
        sessionId: updated.sessionId,
        orderId: updated.orderId,
        callbackStatus: updated.callbackStatus,
        transactionId: updated.transactionId
      });
    } catch (err) {
      console.error('Failed to handle /api/zuelpay-callback:', err);
      sendJson(res, 500, { ok: false, error: err.message || 'ZuelPay callback error.' });
    }
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/wallet-topup-initiate') {
    try {
      const body = await readJsonBody(req);
      const uid = String(body.uid || '').trim();
      const amount = Number(body.amount);

      if (!uid || !Number.isFinite(amount) || amount <= 0 || amount > 50000) {
        sendJson(res, 400, {
          ok: false,
          error: 'Valid student uid and top-up amount (1–50000 INR) are required.'
        });
        return;
      }

      const session = await initiateWalletTopup({
        uid,
        amount,
        campusId: body.campusId,
        email: body.email,
        name: body.name,
        upiApp: body.upiApp
      });
      sendJson(res, 200, session);
    } catch (err) {
      console.error('Failed to handle /api/wallet-topup-initiate:', err);
      sendJson(res, 500, { ok: false, error: err.message || 'Failed to initiate wallet top-up.' });
    }
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/zuelpay-webhook') {
    try {
      const payload = await readJsonBody(req);
      const sessionId = String(payload.sessionId || '').trim();
      const status = String(payload.status || 'PAID').toUpperCase();
      const existing = sessionId ? walletTopupSessions.get(sessionId) : null;

      const uid = String((existing && existing.uid) || payload.uid || '').trim();
      const amount = Number((existing && existing.amount) || payload.amount);
      const transactionId =
        String(payload.transactionId || (existing && existing.transactionId) || '').trim() ||
        `ZP-WLT-${Date.now().toString(36).toUpperCase()}`;

      if (!uid || !Number.isFinite(amount) || amount <= 0) {
        sendJson(res, 400, { ok: false, error: 'Valid uid and positive top-up amount are required.' });
        return;
      }

      if (status !== 'PAID' && status !== 'SUCCESS') {
        sendJson(res, 400, { ok: false, error: `Unsupported ZuelPay webhook status: ${status}` });
        return;
      }

      if (existing && existing.status === 'PAID') {
        sendJson(res, 200, {
          ok: true,
          alreadyProcessed: true,
          sessionId: existing.sessionId,
          uid: existing.uid,
          amount: existing.amount,
          status: 'PAID',
          transactionId: existing.transactionId,
          firestoreUpdated: Boolean(existing.firestoreUpdated),
          newBalance: existing.newBalance ?? null
        });
        return;
      }

      let firestoreUpdated = false;
      let newBalance = null;
      let mode = 'simulated-webhook';

      if (adminDb) {
        try {
          const userRef = adminDb.collection('users').doc(uid);
          newBalance = await adminDb.runTransaction(async (tx) => {
            const snap = await tx.get(userRef);
            if (!snap.exists) {
              throw new Error(`Firestore profile users/${uid} does not exist.`);
            }
            const currentBalance =
              typeof snap.data().balance === 'number' ? snap.data().balance : 0;
            const nextBalance = currentBalance + amount;
            tx.update(userRef, {
              balance: FieldValue.increment(amount),
              updatedAt: FieldValue.serverTimestamp()
            });
            return nextBalance;
          });
          firestoreUpdated = true;
          mode = 'firestore-admin';
        } catch (adminErr) {
          console.warn(
            '[ZuelPay Webhook] Firebase Admin Firestore update skipped (configure GOOGLE_APPLICATION_CREDENTIALS or serviceAccountKey.json for live server writes):',
            adminErr && adminErr.message ? adminErr.message : adminErr
          );
        }
      }

      if (existing) {
        existing.status = 'PAID';
        existing.transactionId = transactionId;
        existing.firestoreUpdated = firestoreUpdated;
        existing.newBalance = newBalance;
        existing.paidAt = Date.now();
        walletTopupSessions.set(sessionId, existing);
      }

      sendJson(res, 200, {
        ok: true,
        mode,
        sessionId: sessionId || transactionId,
        uid,
        amount,
        status: 'PAID',
        transactionId,
        firestoreUpdated,
        newBalance
      });
    } catch (err) {
      console.error('Failed to handle /api/zuelpay-webhook:', err);
      sendJson(res, 500, { ok: false, error: err.message || 'ZuelPay webhook processing failed.' });
    }
    return;
  }

  if (req.method === 'GET' && urlPath === '/api/zuelpay-status') {
    const sessionId = String(parsedUrl.searchParams.get('sessionId') || '').trim();
    const session = zuelpaySessions.get(sessionId);
    if (!session) {
      sendJson(res, 404, { ok: false, error: 'ZuelPay session not found.' });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      sessionId: session.sessionId,
      orderId: session.orderId,
      callbackStatus: session.callbackStatus,
      transactionId: session.transactionId
    });
    return;
  }

  const filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Canoe and Cuisine (Sri Vishnu Educational Society) running at http://127.0.0.1:${PORT}`);
});
