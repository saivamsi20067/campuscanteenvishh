const {
  FieldValue,
  getAdminFirestore,
  getRazorpayCredentials,
  buildRazorpayAuthHeader,
  applyCors,
  sendJson,
  parseBody
} = require('./_lib/server-utils');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Method Not Allowed. Use POST.' });
  }

  try {
    const { keyId, keySecret } = getRazorpayCredentials();
    if (!keyId || !keySecret) {
      return sendJson(res, 500, {
        ok: false,
        error:
          'Razorpay Test Mode credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are missing in server environment variables.'
      });
    }

    const body = await parseBody(req);
    const purpose =
      body.purpose === 'wallet_topup' || body.action === 'wallet-initiate'
        ? 'wallet_topup'
        : 'order';
    const uid = String(body.uid || body.customer?.uid || '').trim();
    const email = String(body.email || body.customer?.email || '').trim().toLowerCase();
    const campusId = String(body.campusId || body.customer?.campusId || '').trim();
    const amount = Number(body.amount !== undefined ? body.amount : body.total);

    if (!uid) {
      return sendJson(res, 400, { ok: false, error: 'Authenticated user uid is required.' });
    }

    if (purpose === 'wallet_topup') {
      if (!Number.isFinite(amount) || amount < 10 || amount > 10000) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Top-up amount must be between ₹10 and ₹10,000.'
        });
      }
    } else if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Valid positive order amount is required.'
      });
    }

    const orderDraft = body.orderDraft && typeof body.orderDraft === 'object' ? body.orderDraft : null;
    const canteenOrderId = String(body.orderId || (orderDraft && orderDraft.id) || '').trim();
    if (purpose === 'order' && !canteenOrderId) {
      return sendJson(res, 400, { ok: false, error: 'Valid canteen orderId is required.' });
    }

    const amountPaise = Math.round(amount * 100);
    const shortStamp = Date.now().toString(36);
    const receipt =
      purpose === 'wallet_topup'
        ? `wlt_${shortStamp}_${uid.replace(/[^A-Za-z0-9]/g, '').slice(0, 10)}`
        : `ord_${canteenOrderId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16)}_${shortStamp}`;

    const razorpayPayload = {
      amount: amountPaise,
      currency: 'INR',
      receipt: receipt.slice(0, 40),
      notes: {
        purpose,
        uid,
        campusId: campusId || 'CAMPUS',
        ...(purpose === 'order' ? { canteenOrderId } : {})
      }
    };

    const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: buildRazorpayAuthHeader(keyId, keySecret),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(razorpayPayload)
    });

    const rzpData = await rzpResponse.json().catch(() => ({}));
    if (!rzpResponse.ok || !rzpData || !rzpData.id) {
      const apiMsg =
        (rzpData && rzpData.error && (rzpData.error.description || rzpData.error.reason)) ||
        rzpData.message ||
        `Razorpay Orders API returned HTTP ${rzpResponse.status}`;
      return sendJson(res, rzpResponse.status >= 400 && rzpResponse.status < 500 ? rzpResponse.status : 502, {
        ok: false,
        error: apiMsg
      });
    }

    const db = getAdminFirestore();
    if (db) {
      await db.collection('razorpay_sessions').doc(rzpData.id).set({
        razorpayOrderId: rzpData.id,
        purpose,
        uid,
        email,
        campusId: campusId || 'CAMPUS',
        amount,
        amountPaise: rzpData.amount,
        currency: rzpData.currency || 'INR',
        receipt: rzpData.receipt || receipt,
        status: 'CREATED',
        ...(purpose === 'order'
          ? {
              canteenOrderId,
              orderDraft: orderDraft || null
            }
          : {}),
        createdAt: FieldValue.serverTimestamp()
      });
    }

    return sendJson(res, 200, {
      ok: true,
      keyId,
      order: {
        id: rzpData.id,
        amount: rzpData.amount,
        currency: rzpData.currency || 'INR',
        receipt: rzpData.receipt || receipt
      },
      razorpayOrderId: rzpData.id,
      amount,
      amountPaise: rzpData.amount,
      currency: rzpData.currency || 'INR',
      receipt: rzpData.receipt || receipt,
      purpose
    });
  } catch (err) {
    console.error('Failed to handle /api/create-razorpay-order:', err);
    return sendJson(res, 500, {
      ok: false,
      error: err && err.message ? err.message : 'Failed to create Razorpay order.'
    });
  }
};
