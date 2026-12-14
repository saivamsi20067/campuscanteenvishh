const {
  getRazorpayCredentials,
  buildRazorpayAuthHeader,
  sendJson,
  parseBody
} = require('./_lib/server-utils');

const ALLOWED_ORIGINS = new Set([
  'https://sves-canoe-cuisine-app.web.app',
  'https://sves-canoe-cuisine-app.firebaseapp.com',
  'http://127.0.0.1:4173',
  'http://localhost:4173'
]);

function applyRefundCors(req, res) {
  const origin = String((req.headers && req.headers.origin) || '').trim();
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : '*';
  res.setHeader('Access-Control-Allow-Origin', allowOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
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
    return true;
  }
  return false;
}

module.exports = async (req, res) => {
  if (applyRefundCors(req, res)) return;

  if (req.method !== 'POST') {
    return sendJson(res, 405, {
      ok: false,
      success: false,
      error: 'Method Not Allowed. Use POST.'
    });
  }

  try {
    const { keyId, keySecret } = getRazorpayCredentials();
    if (!keyId || !keySecret) {
      return sendJson(res, 500, {
        ok: false,
        success: false,
        error:
          'Razorpay Test Mode credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server.'
      });
    }

    const body = await parseBody(req);
    const paymentId = String(body.razorpay_payment_id || body.paymentId || '').trim();
    const reason = String(body.reason || 'Order rejected/cancelled by canteen').trim().slice(0, 200);
    const orderId = String(body.orderId || '').trim();
    const rawAmountPaise = Number(body.amount);

    if (!paymentId) {
      return sendJson(res, 400, {
        ok: false,
        success: false,
        error: 'razorpay_payment_id is required to initiate a refund.'
      });
    }

    if (body.amount !== undefined && (!Number.isFinite(rawAmountPaise) || rawAmountPaise <= 0)) {
      return sendJson(res, 400, {
        ok: false,
        success: false,
        error: 'Refund amount (in paise) must be a positive integer.'
      });
    }

    const refundPayload = {
      ...(Number.isFinite(rawAmountPaise) && rawAmountPaise > 0
        ? { amount: Math.round(rawAmountPaise) }
        : {}),
      speed: 'normal',
      notes: {
        reason,
        ...(orderId ? { canteenOrderId: orderId } : {})
      }
    };

    const rzpRes = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: buildRazorpayAuthHeader(keyId, keySecret),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(refundPayload)
      }
    );

    const rzpData = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok || !rzpData || !rzpData.id) {
      const apiMsg =
        (rzpData && rzpData.error && (rzpData.error.description || rzpData.error.reason)) ||
        rzpData.message ||
        `Razorpay Refunds API returned HTTP ${rzpRes.status}`;
      return sendJson(
        res,
        rzpRes.status >= 400 && rzpRes.status < 500 ? rzpRes.status : 502,
        {
          ok: false,
          success: false,
          error: apiMsg
        }
      );
    }

    return sendJson(res, 200, {
      ok: true,
      success: true,
      refundId: rzpData.id,
      status: rzpData.status || 'processed',
      amount: rzpData.amount,
      paymentId: rzpData.payment_id || paymentId
    });
  } catch (err) {
    console.error('Failed to process Razorpay refund:', err);
    return sendJson(res, 500, {
      ok: false,
      success: false,
      error: err && err.message ? err.message : 'Unable to process Razorpay refund.'
    });
  }
};
