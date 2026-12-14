const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
  applyCors,
  sendJson,
  parseBody
} = require('./_lib/server-utils');

const FIREBASE_CUSTOM_TOKEN_AUDIENCE =
  'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function loadServiceAccountCredentials() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    if (parsed && typeof parsed.private_key === 'string') {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    return parsed;
  }

  const credPath =
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    path.join(__dirname, '..', 'serviceAccountKey.json');
  if (fs.existsSync(credPath)) {
    const parsed = JSON.parse(fs.readFileSync(credPath, 'utf8'));
    if (parsed && typeof parsed.private_key === 'string') {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    return parsed;
  }

  throw new Error('FIREBASE_SERVICE_ACCOUNT environment variable is missing.');
}

function createFirebaseCustomToken(uid, developerClaims, serviceAccount) {
  if (!serviceAccount || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error('Service account client_email and private_key are required to sign tokens.');
  }

  const header = { alg: 'RS256', typ: 'JWT' };
  const iat = Math.floor(Date.now() / 1000);
  const payload = {
    aud: FIREBASE_CUSTOM_TOKEN_AUDIENCE,
    iat,
    exp: iat + 3600,
    iss: serviceAccount.client_email,
    sub: serviceAccount.client_email,
    uid,
    claims: developerClaims
  };

  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(payload))}`;
  const signature = crypto
    .createSign('RSA-SHA256')
    .update(signingInput)
    .sign(serviceAccount.private_key);

  return `${signingInput}.${base64UrlEncode(signature)}`;
}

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

    const serviceAccount = loadServiceAccountCredentials();
    const customToken = createFirebaseCustomToken(
      'sves-kitchen-staff',
      { staff: true, role: 'Staff' },
      serviceAccount
    );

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
