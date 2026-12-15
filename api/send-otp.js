const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { initializeApp, getApps, getApp, cert } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

let firebaseInitError = null;
let firebaseProjectId = 'sves-canoe-cuisine-app';

if (!getApps().length) {
  try {
    const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!rawServiceAccount) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT environment variable is missing.');
    }
    const serviceAccount = JSON.parse(rawServiceAccount);
    if (serviceAccount && typeof serviceAccount.private_key === 'string') {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }
    if (serviceAccount && serviceAccount.project_id) {
      firebaseProjectId = serviceAccount.project_id;
    }
    initializeApp({
      credential: cert(serviceAccount),
      projectId: firebaseProjectId
    });
  } catch (error) {
    firebaseInitError = error?.message || String(error);
    console.error('Firebase admin initialization error:', error);
  }
}

const db = getApps().length ? getFirestore() : null;
const CAMPUS_EMAIL_REGEX = /^[^\s@]+@vishnu\.edu\.in$/i;
const ALLOWED_APP_ORIGINS = new Set([
  'https://sves-canoe-cuisine-app.web.app',
  'https://sves-canoe-cuisine-app.firebaseapp.com'
]);

function validateStrongPassword(password) {
  const pw = String(password || '');
  if (pw.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(pw)) return 'Password must include at least one uppercase letter.';
  if (!/[a-z]/.test(pw)) return 'Password must include at least one lowercase letter.';
  if (!/\d/.test(pw)) return 'Password must include at least one number.';
  if (!/[^A-Za-z0-9]/.test(pw)) return 'Password must include at least one special character.';
  return '';
}

async function getVerifiedTransporter() {
  const smtpUser = String(process.env.SMTP_USER || '').trim();
  const smtpPass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '');
  if (!smtpUser || !smtpPass) {
    const err = new Error(
      !smtpUser && !smtpPass
        ? 'Both SMTP_USER and SMTP_PASS environment variables are missing.'
        : !smtpUser
          ? 'SMTP_USER environment variable is missing.'
          : 'SMTP_PASS environment variable is missing.'
    );
    err.statusCode = 500;
    err.publicError = 'SMTP credentials are missing';
    throw err;
  }
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: smtpUser, pass: smtpPass }
  });
  await transporter.verify();
  return { smtpUser, transporter };
}

async function callIdentityToolkit(endpoint, payload) {
  const app = getApp();
  const tokenInfo = await app.options.credential.getAccessToken();
  const projectId = app.options.projectId || firebaseProjectId;
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${projectId}${endpoint}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenInfo.access_token}`
      },
      body: JSON.stringify(payload)
    }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = data?.error?.message || `Identity Toolkit ${endpoint} failed (${response.status})`;
    const err = new Error(msg);
    err.statusCode = response.status;
    throw err;
  }
  return data;
}

async function lookupAuthUserByEmail(email) {
  const data = await callIdentityToolkit('/accounts:lookup', { email: [email] });
  const users = Array.isArray(data.users) ? data.users : [];
  if (!users.length || !users[0]?.localId) {
    const err = new Error('No registered account found for that @vishnu.edu.in email address.');
    err.code = 'auth/user-not-found';
    throw err;
  }
  return { uid: users[0].localId, email: users[0].email || email };
}

async function updateAuthUserPassword(uid, password) {
  return callIdentityToolkit('/accounts:update', {
    localId: uid,
    password: String(password)
  });
}

async function verifyTimedDoc(docRef, expectedEmail, expiredMessage) {
  const snap = await docRef.get();
  if (!snap.exists) {
    return { ok: false, error: 'Link or code not found. Please request a new one.' };
  }
  const record = snap.data() || {};
  const normalizedExpected = String(expectedEmail || '').trim().toLowerCase();
  const normalizedRecord = String(record.email || snap.id || '').trim().toLowerCase();
  if (normalizedExpected && normalizedRecord !== normalizedExpected) {
    return { ok: false, error: 'This link does not match the provided campus email.' };
  }
  const expiresAtMs = record.expiresAt?.toMillis
    ? record.expiresAt.toMillis()
    : new Date(record.expiresAt).getTime();
  if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs) {
    await docRef.delete().catch(() => {});
    return { ok: false, error: expiredMessage };
  }
  return { ok: true, record };
}

function parseBody(req) {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string') {
    try {
      return Promise.resolve(req.body ? JSON.parse(req.body) : {});
    } catch {
      return Promise.resolve({});
    }
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    if (!db) {
      return res.status(500).json({
        error: 'Firebase Admin is not initialized',
        details: firebaseInitError || 'Firestore instance could not be initialized.'
      });
    }

    const body = await parseBody(req);
    const { action = 'send', email, otp, token, newPassword, appUrl, role } = body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail) {
      return res.status(400).json({ error: 'Email is required' });
    }

    if (!CAMPUS_EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ error: 'Only @vishnu.edu.in campus email addresses are allowed.' });
    }

    if (action === 'forgot-request') {
      let userRecord;
      try {
        userRecord = await lookupAuthUserByEmail(cleanEmail);
      } catch (err) {
        if (err && err.code === 'auth/user-not-found') {
          return res.status(404).json({
            success: false,
            error: 'No registered account found for that @vishnu.edu.in email address.'
          });
        }
        throw err;
      }

      let smtp;
      try {
        smtp = await getVerifiedTransporter();
      } catch (smtpErr) {
        if (smtpErr.statusCode === 500 && smtpErr.publicError) {
          return res.status(500).json({ error: smtpErr.publicError, details: smtpErr.message });
        }
        throw smtpErr;
      }

      const resetToken = crypto.randomBytes(32).toString('hex');
      await db.collection('password_resets').doc(resetToken).set({
        email: cleanEmail,
        uid: userRecord.uid,
        createdAt: FieldValue.serverTimestamp(),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000)
      });

      const baseUrl = ALLOWED_APP_ORIGINS.has(String(appUrl || '').trim())
        ? String(appUrl).trim()
        : 'https://sves-canoe-cuisine-app.web.app';
      const resetLink = `${baseUrl}/?resetToken=${resetToken}&email=${encodeURIComponent(cleanEmail)}`;

      await smtp.transporter.sendMail({
        from: `"Campus Canteen" <${smtp.smtpUser}>`,
        to: cleanEmail,
        subject: 'Reset Your Campus Canteen Password',
        html: `
          <div style="font-family: Arial, sans-serif; padding: 24px; background-color: #fff9f3; color: #333; max-width: 540px;">
            <h2 style="color: #d97706; margin-top: 0;">Campus Canteen Password Reset</h2>
            <p>Hello,</p>
            <p>Follow the button below to reset your <strong>Campus Canteen</strong> password for <strong>${cleanEmail}</strong>:</p>
            <p style="margin: 22px 0;">
              <a href="${resetLink}" style="background-color: #d97706; color: #ffffff; text-decoration: none; padding: 12px 22px; border-radius: 6px; font-weight: bold; display: inline-block;">
                Reset Password
              </a>
            </p>
            <p style="font-size: 13px; color: #555;">Or paste this link into your browser:</p>
            <p style="font-size: 12px; color: #b45309; word-break: break-all;">${resetLink}</p>
            <p style="font-size: 12px; color: #666; margin-top: 18px;">
              This password reset link is strictly valid for <strong>5 minutes</strong>. If you did not ask to reset your password, you can safely ignore this email.
            </p>
            <p style="font-size: 12px; color: #666;">Thanks,<br/>Your Campus Canteen team</p>
          </div>
        `
      });

      return res.status(200).json({
        success: true,
        message: 'Campus Canteen password reset link sent (expires in 5 minutes). Check your inbox and spam folder.'
      });
    }

    if (action === 'forgot-validate') {
      const cleanToken = String(token || '').trim();
      if (!/^[a-f0-9]{64}$/i.test(cleanToken)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid password reset link. Please request a new one.'
        });
      }
      const check = await verifyTimedDoc(
        db.collection('password_resets').doc(cleanToken),
        cleanEmail,
        'This password reset link has expired (5-minute limit). Please request a new reset link.'
      );
      if (!check.ok) {
        return res.status(400).json({ success: false, error: check.error });
      }
      return res.status(200).json({ success: true, valid: true });
    }

    if (action === 'forgot-reset') {
      const cleanToken = String(token || '').trim();
      if (!/^[a-f0-9]{64}$/i.test(cleanToken)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid password reset link. Please request a new one.'
        });
      }
      const pwError = validateStrongPassword(newPassword);
      if (pwError) {
        return res.status(400).json({ success: false, error: pwError });
      }

      const resetDocRef = db.collection('password_resets').doc(cleanToken);
      const check = await verifyTimedDoc(
        resetDocRef,
        cleanEmail,
        'This password reset link has expired (5-minute limit). Please request a new reset link.'
      );
      if (!check.ok) {
        return res.status(400).json({ success: false, error: check.error });
      }

      await updateAuthUserPassword(check.record.uid, newPassword);
      await resetDocRef.delete().catch(() => {});

      return res.status(200).json({
        success: true,
        message: 'Your Campus Canteen password has been updated. Please sign in.'
      });
    }

    const otpDocRef = db.collection('otp_verifications').doc(cleanEmail);

    if (action === 'verify') {
      const cleanOtp = String(otp || '').trim();
      if (!/^\d{6}$/.test(cleanOtp)) {
        return res.status(400).json({ success: false, error: 'Please enter a valid 6-digit OTP.' });
      }

      const check = await verifyTimedDoc(
        otpDocRef,
        cleanEmail,
        'OTP has expired. Please request a new verification code.'
      );
      if (!check.ok) {
        return res.status(400).json({
          success: false,
          error: check.error.includes('not found')
            ? 'No active OTP found for this email. Please resend the verification code.'
            : check.error
        });
      }

      if (String(check.record.otp || '').trim() !== cleanOtp) {
        return res.status(400).json({
          success: false,
          error: 'Invalid 6-digit OTP. Please check your verification email.'
        });
      }

      await otpDocRef.delete().catch(() => {});
      return res.status(200).json({ success: true, verified: true, message: 'OTP verified successfully' });
    }

    if (role === 'Student' || role === 'Faculty') {
      const localPart = cleanEmail.split('@')[0] || '';
      const roleValid =
        role === 'Faculty'
          ? /^[a-z]/i.test(localPart) && !localPart.startsWith('2')
          : localPart.startsWith('2');
      if (!roleValid) {
        return res.status(400).json({
          success: false,
          error: 'Please enter a valid @vishnu.edu.in campus email address for the selected role.'
        });
      }
    }

    let smtp;
    try {
      smtp = await getVerifiedTransporter();
    } catch (smtpErr) {
      if (smtpErr.statusCode === 500 && smtpErr.publicError) {
        return res.status(500).json({ error: smtpErr.publicError, details: smtpErr.message });
      }
      throw smtpErr;
    }

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();

    await otpDocRef.set({
      email: cleanEmail,
      otp: otpCode,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000)
    });

    const mailOptions = {
      from: `"Campus Canteen" <${smtp.smtpUser}>`,
      to: cleanEmail,
      subject: 'Your Campus Canteen Registration OTP Code',
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #fff9f3; color: #333;">
          <h2 style="color: #d97706;">Welcome to Canoe and Cuisine!</h2>
          <p>Please use the verification passcode below to complete your registration and activate your Campus Canteen account:</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 4px; padding: 15px; background-color: #fef3c7; border: 1px solid #f59e0b; display: inline-block; border-radius: 6px; margin: 15px 0; color: #b45309;">
            ${otpCode}
          </div>
          <p style="font-size: 12px; color: #666;">This passcode is strictly confidential and expires in 5 minutes.</p>
        </div>
      `
    };

    await smtp.transporter.sendMail(mailOptions);
    return res.status(200).json({ success: true, message: 'OTP sent successfully. Check your inbox and spam folder.' });
  } catch (error) {
    console.error('Serverless execution failure:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};
