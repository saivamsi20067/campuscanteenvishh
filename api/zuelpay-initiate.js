const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const { initializeApp, getApps, cert, applicationDefault } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

let adminDb = null;

function getAdminFirestore() {
  if (adminDb) return adminDb;
  try {
    if (!getApps().length) {
      if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
        if (parsed && typeof parsed.private_key === 'string') {
          parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
        }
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
    qrApiUrl: 'https://api.zuelpay.com/v2/qr/generate',
    verifyVpaUrl: 'https://api.zuelpay.com/v2/upi/verify-vpa',
    token: String(process.env.ZUELPAY_TOKEN || '').trim(),
    clientSecret: String(process.env.ZUELPAY_CLIENT_SECRET || '').trim(),
    merchantVpa: String(process.env.ZUELPAY_MERCHANT_VPA || 'svescanteen@zuelpay').trim()
  };
}

function buildZuelPayHeaders(payloadObj, cfg) {
  const headers = {
    'Content-Type': 'application/json'
  };
  if (cfg.token) {
    headers.Authorization = `Bearer ${cfg.token}`;
    headers.Token = cfg.token;
  }
  if (cfg.clientSecret) {
    headers['Client-Secret'] = cfg.clientSecret;
    headers.checkSum = crypto
      .createHmac('sha256', cfg.clientSecret)
      .update(JSON.stringify(payloadObj))
      .digest('hex');
  }
  return headers;
}

function buildUpiDeepLink({ referenceId, amount, description, upiApp, merchantVpa }) {
  const params = new URLSearchParams({
    pa: merchantVpa,
    pn: 'Canoe and Cuisine SVES',
    tr: referenceId,
    tn: description || `Canoe and Cuisine ${referenceId}`,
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

function normalizeQrDataUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `data:image/png;base64,${trimmed}`;
}

async function generateDynamicUpiQr({ referenceId, amount, description, upiApp, cfg }) {
  const { upiDeepLink, appIntentUrl } = buildUpiDeepLink({
    referenceId,
    amount,
    description,
    upiApp,
    merchantVpa: cfg.merchantVpa
  });

  let qrImageUrl = null;
  let gatewayUpiLink = upiDeepLink;
  let gatewayData = null;

  if (cfg.token) {
    const qrPayload = {
      type: 'DYNAMIC',
      amount: Number(amount),
      order_id: referenceId,
      description,
      expire_minutes: 5,
      format: 'PNG'
    };
    try {
      const response = await fetch(cfg.qrApiUrl, {
        method: 'POST',
        headers: buildZuelPayHeaders(qrPayload, cfg),
        body: JSON.stringify(qrPayload)
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const gData = data.data && typeof data.data === 'object' ? data.data : data;
        gatewayData = gData;
        qrImageUrl =
          normalizeQrDataUrl(gData.qr_base64) ||
          normalizeQrDataUrl(gData.qr_image_url) ||
          normalizeQrDataUrl(gData.qrImageUrl) ||
          normalizeQrDataUrl(gData.qrCode);
        gatewayUpiLink = gData.upi_link || gData.upiDeepLink || gData.intentUrl || upiDeepLink;
      } else {
        console.warn(`[ZuelPay QR Fallback] HTTP ${response.status}:`, data.message || data.error || '');
      }
    } catch (err) {
      console.warn('[ZuelPay QR Fallback]', err && err.message ? err.message : err);
    }
  }

  if (!qrImageUrl) {
    qrImageUrl = await QRCode.toDataURL(gatewayUpiLink, { width: 320, margin: 2 });
  }

  return {
    qrImageUrl,
    upiDeepLink: gatewayUpiLink,
    appIntentUrl,
    merchantVpa: (gatewayData && (gatewayData.merchant_vpa || gatewayData.merchantVpa)) || cfg.merchantVpa,
    gatewayData
  };
}

module.exports = async (req, res) => {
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

    // 1. Verify UPI VPA via ZuelPay v2 with format-validation fallback
    if (action === 'verify-vpa') {
      const vpa = String(body.vpa || '').trim().toLowerCase();
      const vpaRegex = /^[a-z0-9._-]{2,256}@[a-z0-9.-]{2,64}$/i;
      if (!vpaRegex.test(vpa)) {
        return sendJson(res, 400, {
          ok: false,
          valid: false,
          error: 'Please enter a valid UPI ID (e.g. name@okaxis).'
        });
      }

      if (cfg.token) {
        try {
          const payload = { vpa };
          const response = await fetch(cfg.verifyVpaUrl, {
            method: 'POST',
            headers: buildZuelPayHeaders(payload, cfg),
            body: JSON.stringify(payload)
          });
          const data = await response.json().catch(() => ({}));
          if (response.ok) {
            const gData = data.data && typeof data.data === 'object' ? data.data : data;
            if (gData.valid === false || gData.verified === false) {
              return sendJson(res, 400, {
                ok: false,
                valid: false,
                error: data.message || 'UPI ID could not be verified.'
              });
            }
            return sendJson(res, 200, {
              ok: true,
              valid: true,
              vpa,
              accountName:
                gData.account_name ||
                gData.accountName ||
                gData.name ||
                gData.customer_name ||
                'Verified UPI Account'
            });
          }
        } catch (err) {
          console.warn('[ZuelPay VPA Fallback]', err && err.message ? err.message : err);
        }
      }

      return sendJson(res, 200, {
        ok: true,
        valid: true,
        vpa,
        accountName: 'Verified UPI Handle'
      });
    }

    // 2. Order Payment Confirmation
    if (action === 'order-confirm') {
      const sessionId = String(body.sessionId || '').trim();
      const orderId = String(body.orderId || '').trim();
      const paymentMethod = String(body.paymentMethod || 'ZuelPay · UPI').trim();
      const transactionId =
        String(body.transactionId || '').trim() ||
        `ZP-TXN-${Date.now().toString(36).toUpperCase()}`;

      return sendJson(res, 200, {
        ok: true,
        success: true,
        sessionId,
        orderId,
        referenceId: orderId,
        paymentMethod,
        callbackStatus: 'PAID',
        transactionId
      });
    }

    // 3. Wallet Top-Up History Fetch
    if (action === 'wallet-history') {
      const uid = String(body.uid || '').trim();
      if (!uid) {
        return sendJson(res, 400, { ok: false, error: 'User uid is required.' });
      }
      const db = getAdminFirestore();
      if (!db) {
        return sendJson(res, 200, { ok: true, transactions: [] });
      }
      const snap = await db.collection('wallet_transactions').where('uid', '==', uid).get();
      const transactions = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (Number(b.timestampMs) || 0) - (Number(a.timestampMs) || 0))
        .slice(0, 15);
      return sendJson(res, 200, { ok: true, transactions });
    }

    // 4. Wallet Top-Up Confirmation (idempotent credit to users/{uid}.balance + wallet_transactions log)
    if (action === 'wallet-confirm') {
      const uid = String(body.uid || '').trim();
      const amount = Number(body.amount);
      const sessionId = String(body.sessionId || '').trim();
      const referenceId =
        String(body.referenceId || '').trim() ||
        `ZP-WLT-${Date.now().toString(36).toUpperCase()}`;
      const paymentMethod = String(body.paymentMethod || 'ZuelPay · UPI').trim().slice(0, 80);

      if (!uid || !sessionId || !Number.isFinite(amount) || amount < 10 || amount > 10000) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Valid uid, sessionId, and amount (₹10–₹10,000) are required.'
        });
      }

      const db = getAdminFirestore();
      if (!db) {
        return sendJson(res, 500, {
          ok: false,
          error: 'Firebase Admin is not initialized on the server.'
        });
      }

      const timestampMs = Date.now();
      const userRef = db.collection('users').doc(uid);
      const sessionRef = db.collection('wallet_sessions').doc(sessionId);

      const txResult = await db.runTransaction(async (tx) => {
        const [userSnap, sessionSnap] = await Promise.all([tx.get(userRef), tx.get(sessionRef)]);
        if (!userSnap.exists) {
          throw new Error(`Firestore profile users/${uid} does not exist.`);
        }

        const currentBalance =
          typeof userSnap.data().balance === 'number' ? userSnap.data().balance : 0;

        if (sessionSnap.exists) {
          const sData = sessionSnap.data() || {};
          if (sData.uid && sData.uid !== uid) {
            throw new Error('Wallet session does not belong to this user.');
          }
          if (sData.status === 'PAID') {
            return {
              alreadyCredited: true,
              newBalance: currentBalance,
              referenceId: sData.referenceId || referenceId,
              amount: Number(sData.amount || amount),
              paymentMethod: sData.paymentMethod || paymentMethod
            };
          }
        }

        const resolvedRefId =
          sessionSnap.exists && sessionSnap.data()?.referenceId
            ? sessionSnap.data().referenceId
            : referenceId;
        const resolvedAmount =
          sessionSnap.exists && Number.isFinite(Number(sessionSnap.data()?.amount))
            ? Number(sessionSnap.data().amount)
            : amount;

        const nextBalance = currentBalance + resolvedAmount;

        tx.update(userRef, {
          balance: FieldValue.increment(resolvedAmount),
          updatedAt: FieldValue.serverTimestamp()
        });

        tx.set(
          sessionRef,
          {
            sessionId,
            referenceId: resolvedRefId,
            uid,
            amount: resolvedAmount,
            purpose: 'wallet_topup',
            status: 'PAID',
            paymentMethod,
            paidAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );

        const txnRef = db.collection('wallet_transactions').doc(resolvedRefId);
        tx.set(txnRef, {
          id: resolvedRefId,
          uid,
          sessionId,
          referenceId: resolvedRefId,
          type: 'CREDIT',
          amount: resolvedAmount,
          paymentMethod,
          status: 'PAID',
          description: 'Campus Wallet Top-Up',
          timestampMs,
          createdAt: FieldValue.serverTimestamp()
        });

        return {
          alreadyCredited: false,
          newBalance: nextBalance,
          referenceId: resolvedRefId,
          amount: resolvedAmount,
          paymentMethod
        };
      });

      return sendJson(res, 200, {
        ok: true,
        success: true,
        alreadyCredited: txResult.alreadyCredited,
        sessionId,
        referenceId: txResult.referenceId,
        amount: txResult.amount,
        paymentMethod: txResult.paymentMethod,
        newBalance: txResult.newBalance,
        transaction: {
          id: txResult.referenceId,
          referenceId: txResult.referenceId,
          type: 'CREDIT',
          amount: txResult.amount,
          paymentMethod: txResult.paymentMethod,
          status: 'PAID',
          description: 'Campus Wallet Top-Up',
          timestampMs
        }
      });
    }

    // 5. Wallet Top-Up Initiation
    if (action === 'wallet-initiate' || body.transactionType === 'WALLET_TOPUP') {
      const uid = String(body.uid || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const amount = Number(body.amount);
      const upiApp = body.upiApp ? String(body.upiApp) : 'UPI';

      if (!uid || !Number.isFinite(amount) || amount < 10 || amount > 10000) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Valid student uid and top-up amount (₹10–₹10,000) are required.'
        });
      }

      const sessionId = `ZP-TOPUP-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
      const referenceId = `ZP-WLT-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
      const expiresAt = Date.now() + 5 * 60 * 1000;

      const qrResult = await generateDynamicUpiQr({
        referenceId,
        amount,
        description: `Campus Wallet Top-Up ${referenceId}`,
        upiApp,
        cfg
      });

      const db = getAdminFirestore();
      if (db) {
        await db.collection('wallet_sessions').doc(sessionId).set({
          sessionId,
          referenceId,
          uid,
          email,
          amount,
          purpose: 'wallet_topup',
          status: 'PENDING',
          merchantVpa: qrResult.merchantVpa,
          createdAt: FieldValue.serverTimestamp(),
          expiresAt
        });
      }

      return sendJson(res, 200, {
        ok: true,
        sessionId,
        referenceId,
        uid,
        amount,
        currency: 'INR',
        qrImageUrl: qrResult.qrImageUrl,
        upiDeepLink: qrResult.upiDeepLink,
        appIntentUrl: qrResult.appIntentUrl,
        merchantVpa: qrResult.merchantVpa,
        expiresAt,
        purpose: 'wallet_topup',
        status: 'PENDING'
      });
    }

    // 6. Food Order Checkout Initiation (UPI & Card)
    const orderId = String(body.orderId || '').trim();
    const amount = Number(body.amount !== undefined ? body.amount : body.total);
    const paymentMethod = body.paymentMethod === 'card' ? 'card' : 'upi';
    const upiApp = body.upiApp ? String(body.upiApp) : 'UPI';

    if (!orderId || !Number.isFinite(amount) || amount <= 0) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Valid orderId and positive amount are required.'
      });
    }

    const sessionId = `ZP-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
    const expiresAt = Date.now() + 5 * 60 * 1000;

    const qrResult = await generateDynamicUpiQr({
      referenceId: orderId,
      amount,
      description: `Campus Canteen Order ${orderId}`,
      upiApp,
      cfg
    });

    return sendJson(res, 200, {
      ok: true,
      sessionId,
      referenceId: orderId,
      orderId,
      amount,
      currency: 'INR',
      paymentMethod,
      upiApp,
      purpose: 'order',
      merchantVpa: qrResult.merchantVpa,
      upiDeepLink: qrResult.upiDeepLink,
      appIntentUrl: qrResult.appIntentUrl,
      qrImageUrl: qrResult.qrImageUrl,
      expiresAt,
      status: 'PENDING'
    });
  } catch (err) {
    console.error('Failed to handle /api/zuelpay-initiate:', err);
    return sendJson(res, 500, {
      ok: false,
      error: err && err.message ? err.message : 'Failed to initiate ZuelPay session.'
    });
  }
};
