const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { initializeApp, getApps, cert, applicationDefault } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

let adminDb = null;

function getAdminFirestore() {
  if (adminDb) return adminDb;
  try {
    if (!getApps().length) {
      if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
        initializeApp({
          credential: cert(parsed),
          projectId: parsed.project_id || 'sves-canoe-cuisine-app'
        });
      } else {
        const credPath =
          process.env.GOOGLE_APPLICATION_CREDENTIALS ||
          path.join(__dirname, '..', 'serviceAccountKey.json');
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
    }
    adminDb = getFirestore();
  } catch (err) {
    console.warn('[Firebase Admin] Disabled:', err && err.message ? err.message : err);
    adminDb = null;
  }
  return adminDb;
}

function sendJson(res, statusCode, payload) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    return req.body ? JSON.parse(req.body) : {};
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 32768) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function getZuelPayConfig() {
  return {
    apiUrl: process.env.ZUELPAY_API_URL || 'https://api.zuelpay.in/v2/upi/collect',
    token: process.env.ZUELPAY_TOKEN || '',
    clientSecret: process.env.ZUELPAY_CLIENT_SECRET || '',
    merchantVpa: process.env.ZUELPAY_MERCHANT_VPA || 'svescanteen@zuelpay'
  };
}

function buildZuelPayChecksum(payloadObj, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(JSON.stringify(payloadObj))
    .digest('hex');
}

function buildUpiDeepLink({ orderId, amount, upiApp, merchantVpa }) {
  const params = new URLSearchParams({
    pa: merchantVpa,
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

async function callZuelPayGateway(requestBody, cfg) {
  if (!cfg.token || !cfg.clientSecret) {
    return { mode: 'sandbox', gatewayData: null };
  }

  const checkSum = buildZuelPayChecksum(requestBody, cfg.clientSecret);
  try {
    const response = await fetch(cfg.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Token: cfg.token,
        'Client-Secret': cfg.clientSecret,
        checkSum,
        Authorization: `Bearer ${cfg.token}`
      },
      body: JSON.stringify(requestBody)
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      const gatewayData = data.data && typeof data.data === 'object' ? data.data : data;
      return { mode: 'zuelpay', gatewayData, rawResponse: data };
    }

    const upstreamError = data.message || data.error || `ZuelPay HTTP ${response.status}`;
    console.warn(`[ZuelPay Fallback] ${upstreamError}`);
    return { mode: 'zuelpay-fallback', gatewayData: null, upstreamError };
  } catch (err) {
    const upstreamError = err && err.message ? err.message : 'Network error reaching ZuelPay';
    console.warn(`[ZuelPay Fallback] ${upstreamError}`);
    return { mode: 'zuelpay-fallback', gatewayData: null, upstreamError };
  }
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    if (typeof res.status === 'function') {
      res.status(200).end();
    } else {
      res.writeHead(200);
      res.end();
    }
    return;
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Method Not Allowed. Use POST.' });
  }

  try {
    const body = await parseBody(req);
    const action = String(body.action || '').trim();
    const cfg = getZuelPayConfig();

    // 0. Order Payment Callback Confirmation
    if (action === 'order-confirm') {
      const sessionId = String(body.sessionId || '').trim();
      const orderId = String(body.orderId || '').trim();
      const transactionId =
        String(body.transactionId || '').trim() ||
        `ZP-TXN-${Date.now().toString(36).toUpperCase()}`;
      return sendJson(res, 200, {
        ok: true,
        sessionId,
        orderId,
        callbackStatus: 'PAID',
        transactionId
      });
    }

    // 1. Wallet Top-Up Confirmation (increments users/{uid}.balance via Firebase Admin)
    if (action === 'wallet-confirm') {
      const uid = String(body.uid || '').trim();
      const amount = Number(body.amount);
      const sessionId = String(body.sessionId || '').trim();
      const status = String(body.status || 'PAID').toUpperCase();
      const transactionId =
        String(body.transactionId || '').trim() ||
        `ZP-WLT-${Date.now().toString(36).toUpperCase()}`;

      if (!uid || !Number.isFinite(amount) || amount <= 0 || amount > 50000) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Valid uid and positive top-up amount are required.'
        });
      }

      if (status !== 'PAID' && status !== 'SUCCESS') {
        return sendJson(res, 400, {
          ok: false,
          error: `Unsupported ZuelPay confirmation status: ${status}`
        });
      }

      let firestoreUpdated = false;
      let newBalance = null;
      let mode = 'simulated-webhook';

      const db = getAdminFirestore();
      if (db) {
        try {
          const userRef = db.collection('users').doc(uid);
          newBalance = await db.runTransaction(async (tx) => {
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
            '[ZuelPay Wallet] Firebase Admin Firestore update skipped:',
            adminErr && adminErr.message ? adminErr.message : adminErr
          );
        }
      }

      return sendJson(res, 200, {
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
    }

    // 2. Wallet Top-Up Initiation
    if (action === 'wallet-initiate' || body.transactionType === 'WALLET_TOPUP') {
      const uid = String(body.uid || '').trim();
      const amount = Number(body.amount);
      const upiApp = body.upiApp ? String(body.upiApp) : 'UPI';

      if (!uid || !Number.isFinite(amount) || amount <= 0 || amount > 50000) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Valid student uid and top-up amount (1–50000 INR) are required.'
        });
      }

      const sessionId = `ZP-TOPUP-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
      const transactionId = `ZP-WLT-${Date.now().toString(36).toUpperCase()}`;
      const { upiDeepLink } = buildUpiDeepLink({
        orderId: sessionId,
        amount,
        upiApp,
        merchantVpa: cfg.merchantVpa
      });

      const requestBody = {
        merchantOrderId: sessionId,
        sessionId,
        transactionType: 'WALLET_TOPUP',
        amount,
        currency: 'INR',
        paymentMode: 'UPI_INTENT',
        upiApp,
        customer: {
          uid,
          campusId: body.campusId ? String(body.campusId) : '',
          name: body.name ? String(body.name) : 'Campus User',
          email: body.email ? String(body.email) : ''
        }
      };

      const gw = await callZuelPayGateway(requestBody, cfg);

      return sendJson(res, 200, {
        ok: true,
        mode: gw.mode === 'zuelpay' ? 'zuelpay' : 'zuelpay-simulated',
        sessionId,
        transactionId,
        uid,
        amount,
        currency: 'INR',
        status: 'PROCESSING',
        merchantVpa: cfg.merchantVpa,
        upiDeepLink,
        gatewayResponse: gw.rawResponse || null
      });
    }

    // 3. Order Checkout Initiation (UPI & Card)
    const orderId = String(body.orderId || '').trim();
    const amount = Number(body.amount !== undefined ? body.amount : body.total);
    const paymentMethod = body.paymentMethod === 'card' ? 'card' : 'upi';
    const upiApp = body.upiApp ? String(body.upiApp) : 'UPI';
    const upiId = body.upiId ? String(body.upiId).trim() : '';

    if (!orderId || !Number.isFinite(amount) || amount <= 0) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Valid orderId and positive amount are required.'
      });
    }

    const sessionId = `ZP-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
    const { upiDeepLink, appIntentUrl } = buildUpiDeepLink({
      orderId,
      amount,
      upiApp,
      merchantVpa: cfg.merchantVpa
    });

    const requestBody = {
      merchantOrderId: orderId,
      orderId,
      sessionId,
      amount,
      currency: 'INR',
      paymentMode: paymentMethod === 'card' ? 'CARD' : 'UPI_INTENT',
      upiApp,
      customerVpa: upiId || undefined,
      customer: {
        uid: body.customer && body.customer.uid ? String(body.customer.uid) : '',
        campusId: body.customer && body.customer.campusId ? String(body.customer.campusId) : '',
        name: body.customer && body.customer.name ? String(body.customer.name) : 'Campus User',
        email: body.customer && body.customer.email ? String(body.customer.email) : ''
      },
      metadata: {
        slotLabel: body.slotLabel || '',
        counter: body.counter || '',
        itemCount: Array.isArray(body.items) ? body.items.length : 0
      }
    };

    const gw = await callZuelPayGateway(requestBody, cfg);
    const gData = gw.gatewayData || {};

    return sendJson(res, 200, {
      ok: true,
      mode: gw.mode,
      upstreamError: gw.upstreamError || undefined,
      sessionId: gData.sessionId || gData.txnId || gData.transactionId || sessionId,
      orderId,
      amount,
      currency: 'INR',
      paymentMethod,
      upiApp,
      merchantVpa: gData.merchantVpa || cfg.merchantVpa,
      upiDeepLink: gData.upiDeepLink || gData.intentUrl || gData.upi_link || upiDeepLink,
      appIntentUrl: gData.appIntentUrl || gData.intentUrl || appIntentUrl,
      qrPayload: gData.qrPayload || gData.qrString || gData.upiDeepLink || upiDeepLink,
      qrImageUrl: gData.qrImageUrl || gData.qrCode || null,
      checkoutUrl: gData.checkoutUrl || gData.paymentUrl || null,
      callbackStatus: gData.callbackStatus || gData.status || 'PENDING',
      transactionId: gData.transactionId || gData.txnId || null,
      gatewayResponse: gw.rawResponse || undefined
    });
  } catch (err) {
    console.error('Failed to handle /api/zuelpay-initiate:', err);
    return sendJson(res, 500, {
      ok: false,
      error: err && err.message ? err.message : 'Failed to initiate ZuelPay session.'
    });
  }
};
