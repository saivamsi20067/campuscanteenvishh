const { getAuth } = require('firebase-admin/auth');
const {
  getAdminFirestore,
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
    const body = await parseBody(req);
    const submittedPin = String(body.pin || '').trim();
    const expectedPin = String(process.env.STAFF_PORTAL_PIN || 'SVES2026').trim();

    if (!submittedPin) {
      return sendJson(res, 400, { ok: false, error: 'Staff PIN is required.' });
    }

    if (submittedPin !== expectedPin) {
      return sendJson(res, 401, {
        ok: false,
        error: 'Incorrect Staff PIN. Please check your credentials and try again.'
      });
    }

    const db = getAdminFirestore();
    if (!db) {
      return sendJson(res, 500, {
        ok: false,
        error: 'Firebase Admin SDK is not initialized on the server.'
      });
    }

    const customToken = await getAuth().createCustomToken('sves-kitchen-staff', {
      staff: true,
      role: 'Staff'
    });

    return sendJson(res, 200, {
      ok: true,
      customToken,
      staffProfile: {
        id: 'sves-kitchen-staff',
        name: 'Lake View Kitchen Staff',
        role: 'Staff'
      }
    });
  } catch (err) {
    console.error('Failed to handle /api/staff-auth:', err);
    return sendJson(res, 500, {
      ok: false,
      error: err && err.message ? err.message : 'Unable to authenticate kitchen staff session.'
    });
  }
};
