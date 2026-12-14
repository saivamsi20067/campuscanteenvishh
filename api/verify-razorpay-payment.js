const crypto = require('crypto');
const {
  FieldValue,
  getAdminFirestore,
  getRazorpayCredentials,
  buildRazorpayAuthHeader,
  applyCors,
  sendJson,
  parseBody
} = require('./_lib/server-utils');

function verifyRazorpaySignature(orderId, paymentId, signature, secret) {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(String(signature).trim(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

function formatPaymentMethodLabel(rzpPayment) {
  if (!rzpPayment || !rzpPayment.method) return 'Razorpay';
  const method = String(rzpPayment.method).toLowerCase();
  if (method === 'upi') {
    return rzpPayment.vpa ? `Razorpay · UPI (${rzpPayment.vpa})`.slice(0, 60) : 'Razorpay · UPI';
  }
  if (method === 'card' && rzpPayment.card) {
    const network = rzpPayment.card.network || 'Card';
    const last4 = rzpPayment.card.last4 ? ` •••• ${rzpPayment.card.last4}` : '';
    return `Razorpay · ${network}${last4}`.slice(0, 60);
  }
  if (method === 'netbanking') {
    return rzpPayment.bank
      ? `Razorpay · NetBanking (${rzpPayment.bank})`.slice(0, 60)
      : 'Razorpay · NetBanking';
  }
  if (method === 'wallet') {
    return rzpPayment.wallet
      ? `Razorpay · ${rzpPayment.wallet}`.slice(0, 60)
      : 'Razorpay · Wallet';
  }
  return `Razorpay · ${method}`.slice(0, 60);
}

function sanitizeOrderItems(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && item.name)
    .slice(0, 50)
    .map((item) => ({
      name: String(item.name).slice(0, 120),
      qty: Math.max(1, Math.min(50, Math.round(Number(item.qty) || 1))),
      price: Number(item.price) || 0
    }));
}

async function fetchRazorpayPaymentDetails(paymentId, keyId, keySecret) {
  if (!paymentId || !keyId || !keySecret) return null;
  try {
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
      headers: {
        Authorization: buildRazorpayAuthHeader(keyId, keySecret)
      }
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch {
    return null;
  }
}

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return sendJson(res, 405, { ok: false, error: 'Method Not Allowed. Use POST.' });
  }

  try {
    const body = await parseBody(req);
    const action = String(body.action || '').trim();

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

    const { keyId, keySecret } = getRazorpayCredentials();
    if (!keySecret) {
      return sendJson(res, 500, {
        ok: false,
        error: 'RAZORPAY_KEY_SECRET is not configured on the server.'
      });
    }

    const razorpayOrderId = String(body.razorpay_order_id || '').trim();
    const razorpayPaymentId = String(body.razorpay_payment_id || '').trim();
    const razorpaySignature = String(body.razorpay_signature || '').trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return sendJson(res, 400, {
        ok: false,
        verified: false,
        error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.'
      });
    }

    const isValidSig = verifyRazorpaySignature(
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      keySecret
    );
    if (!isValidSig) {
      return sendJson(res, 400, {
        ok: false,
        verified: false,
        error: 'Razorpay payment signature verification failed.'
      });
    }

    const db = getAdminFirestore();
    if (!db) {
      return sendJson(res, 500, {
        ok: false,
        error: 'Firebase Admin is not initialized on the server.'
      });
    }

    const rzpPayment = await fetchRazorpayPaymentDetails(razorpayPaymentId, keyId, keySecret);
    if (rzpPayment && rzpPayment.order_id && rzpPayment.order_id !== razorpayOrderId) {
      return sendJson(res, 400, {
        ok: false,
        verified: false,
        error: 'Payment order_id mismatch.'
      });
    }
    const paymentMethodLabel = formatPaymentMethodLabel(rzpPayment);

    const sessionRef = db.collection('razorpay_sessions').doc(razorpayOrderId);
    const requestUid = String(body.uid || '').trim();
    const requestPurpose = body.purpose === 'wallet_topup' ? 'wallet_topup' : 'order';

    if (requestPurpose === 'wallet_topup') {
      const uid = requestUid;
      if (!uid) {
        return sendJson(res, 400, { ok: false, error: 'User uid is required for wallet top-up.' });
      }

      const timestampMs = Date.now();
      const userRef = db.collection('users').doc(uid);
      const txnRef = db.collection('wallet_transactions').doc(razorpayPaymentId);

      const txResult = await db.runTransaction(async (tx) => {
        const [userSnap, sessionSnap, existingTxnSnap] = await Promise.all([
          tx.get(userRef),
          tx.get(sessionRef),
          tx.get(txnRef)
        ]);

        if (!userSnap.exists) {
          throw new Error(`Firestore profile users/${uid} does not exist.`);
        }

        const sessionData = sessionSnap.exists ? sessionSnap.data() || {} : null;
        if (sessionData && sessionData.uid && sessionData.uid !== uid) {
          throw new Error('Payment session does not belong to this user.');
        }

        const currentBalance =
          typeof userSnap.data().balance === 'number' ? userSnap.data().balance : 0;

        const resolvedAmount =
          sessionData && Number.isFinite(Number(sessionData.amount))
            ? Number(sessionData.amount)
            : Number(body.amount);

        if (!Number.isFinite(resolvedAmount) || resolvedAmount < 10 || resolvedAmount > 10000) {
          throw new Error('Invalid wallet top-up amount.');
        }

        if ((sessionData && sessionData.status === 'PAID') || existingTxnSnap.exists) {
          const existingTxn = existingTxnSnap.exists
            ? existingTxnSnap.data()
            : {
                id: razorpayPaymentId,
                uid,
                referenceId: razorpayPaymentId,
                razorpayOrderId,
                type: 'CREDIT',
                amount: resolvedAmount,
                paymentMethod: (sessionData && sessionData.paymentMethod) || paymentMethodLabel,
                status: 'PAID',
                description: 'Campus Wallet Top-Up',
                timestampMs
              };
          return {
            alreadyCredited: true,
            newBalance: currentBalance,
            amount: resolvedAmount,
            paymentMethod: existingTxn.paymentMethod || paymentMethodLabel,
            transaction: existingTxn
          };
        }

        const nextBalance = currentBalance + resolvedAmount;

        tx.update(userRef, {
          balance: FieldValue.increment(resolvedAmount),
          updatedAt: FieldValue.serverTimestamp()
        });

        tx.set(
          sessionRef,
          {
            razorpayOrderId,
            razorpayPaymentId,
            uid,
            amount: resolvedAmount,
            purpose: 'wallet_topup',
            status: 'PAID',
            paymentMethod: paymentMethodLabel,
            paidAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );

        const txnPayload = {
          id: razorpayPaymentId,
          uid,
          referenceId: razorpayPaymentId,
          razorpayOrderId,
          type: 'CREDIT',
          amount: resolvedAmount,
          paymentMethod: paymentMethodLabel,
          status: 'PAID',
          description: 'Campus Wallet Top-Up',
          timestampMs,
          createdAt: FieldValue.serverTimestamp()
        };
        tx.set(txnRef, txnPayload);

        return {
          alreadyCredited: false,
          newBalance: nextBalance,
          amount: resolvedAmount,
          paymentMethod: paymentMethodLabel,
          transaction: {
            ...txnPayload,
            createdAt: timestampMs
          }
        };
      });

      return sendJson(res, 200, {
        ok: true,
        success: true,
        verified: true,
        purpose: 'wallet_topup',
        alreadyCredited: txResult.alreadyCredited,
        paymentId: razorpayPaymentId,
        razorpayOrderId,
        referenceId: razorpayPaymentId,
        amount: txResult.amount,
        paymentMethod: txResult.paymentMethod,
        newBalance: txResult.newBalance,
        transaction: txResult.transaction
      });
    }

    // Order payment verification -> save order strictly after signature check
    const rawDraft = body.orderDraft && typeof body.orderDraft === 'object' ? body.orderDraft : null;

    const orderResult = await db.runTransaction(async (tx) => {
      const sessionSnap = await tx.get(sessionRef);
      const sessionData = sessionSnap.exists ? sessionSnap.data() || {} : null;
      const draft = rawDraft || (sessionData && sessionData.orderDraft) || null;

      if (!draft || !draft.id) {
        throw new Error('Order details are missing for payment verification.');
      }

      const resolvedUid = String((sessionData && sessionData.uid) || draft.uid || requestUid || '').trim();
      if (!resolvedUid || (requestUid && resolvedUid !== requestUid)) {
        throw new Error('Order ownership mismatch during verification.');
      }

      const orderId = String(draft.id).slice(0, 32);
      const orderRef = db.collection('orders').doc(orderId);
      const existingOrderSnap = await tx.get(orderRef);

      if (existingOrderSnap.exists) {
        const existingOrder = existingOrderSnap.data();
        return {
          alreadyProcessed: true,
          order: existingOrder
        };
      }

      const nowMs = Date.now();
      const totalAmount = Number(sessionData && sessionData.amount ? sessionData.amount : draft.total);
      const approxPrepMinutes = Math.max(1, Math.min(180, Math.round(Number(draft.approxPrepMinutes || draft.waitMinutes) || 5)));
      const estimatedReadyAt = Number(draft.estimatedReadyAt || draft.arrivalTimeMs) || (nowMs + approxPrepMinutes * 60000);
      const paidOrder = {
        id: orderId,
        uid: resolvedUid,
        userId: resolvedUid,
        campusId: String((sessionData && sessionData.campusId) || draft.campusId || 'CAMPUS').slice(0, 32),
        ...(draft.studentName ? { studentName: String(draft.studentName).slice(0, 100) } : {}),
        createdAt: Number(draft.createdAt) || nowMs,
        arrivalTimeMs: estimatedReadyAt,
        waitMinutes: approxPrepMinutes,
        approxPrepMinutes,
        estimatedReadyAt,
        prepTimeUpdatedAt: null,
        readyAt: null,
        slotLabel: String(draft.slotLabel || 'ASAP (Live Kitchen Queue)').slice(0, 80),
        counter: String(draft.counter || 'Counter A · Lake View').slice(0, 80),
        status: 'Order Confirmed',
        approvedAt: null,
        paymentMethod: 'razorpay',
        paymentDetails: paymentMethodLabel,
        razorpayPaymentId,
        transactionId: razorpayPaymentId,
        total: totalAmount,
        totalAmount,
        refundId: null,
        refundStatus: 'none',
        cancelReason: null,
        refundedAt: null,
        items: sanitizeOrderItems(draft.items)
      };

      if (!paidOrder.items.length || !Number.isFinite(paidOrder.total) || paidOrder.total <= 0) {
        throw new Error('Invalid order items or total.');
      }

      tx.set(orderRef, paidOrder);
      tx.set(
        sessionRef,
        {
          razorpayOrderId,
          razorpayPaymentId,
          canteenOrderId: orderId,
          uid: resolvedUid,
          purpose: 'order',
          status: 'PAID',
          paymentMethod: paymentMethodLabel,
          paidAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );

      return {
        alreadyProcessed: false,
        order: paidOrder
      };
    });

    return sendJson(res, 200, {
      ok: true,
      success: true,
      verified: true,
      purpose: 'order',
      alreadyProcessed: orderResult.alreadyProcessed,
      paymentId: razorpayPaymentId,
      razorpayOrderId,
      paymentMethod: orderResult.order.paymentMethod || paymentMethodLabel,
      order: orderResult.order
    });
  } catch (err) {
    console.error('Failed to verify Razorpay payment:', err);
    return sendJson(res, 500, {
      ok: false,
      verified: false,
      error: err && err.message ? err.message : 'Failed to verify Razorpay payment.'
    });
  }
};
