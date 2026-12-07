const nodemailer = require('nodemailer');
const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

let firebaseInitError = null;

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
    initializeApp({
      credential: cert(serviceAccount)
    });
  } catch (error) {
    firebaseInitError = error?.message || String(error);
    console.error('Firebase admin initialization error:', error);
  }
}

const db = getApps().length ? getFirestore() : null;
const CAMPUS_EMAIL_REGEX = /^[^\s@]+@vishnu\.edu\.in$/i;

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
    const { action = 'send', email, otp } = body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail) {
      return res.status(400).json({ error: 'Email is required' });
    }

    if (!CAMPUS_EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ error: 'Only @vishnu.edu.in campus email addresses are allowed.' });
    }

    const otpDocRef = db.collection('otp_verifications').doc(cleanEmail);

    if (action === 'verify') {
      const cleanOtp = String(otp || '').trim();
      if (!/^\d{6}$/.test(cleanOtp)) {
        return res.status(400).json({ success: false, error: 'Please enter a valid 6-digit OTP.' });
      }

      const otpSnap = await otpDocRef.get();
      if (!otpSnap.exists) {
        return res.status(400).json({
          success: false,
          error: 'No active OTP found for this email. Please resend the verification code.'
        });
      }

      const record = otpSnap.data() || {};
      const expiresAtMs = record.expiresAt?.toMillis
        ? record.expiresAt.toMillis()
        : new Date(record.expiresAt).getTime();

      if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs) {
        await otpDocRef.delete().catch(() => {});
        return res.status(400).json({
          success: false,
          error: 'OTP has expired. Please request a new verification code.'
        });
      }

      if (String(record.otp || '').trim() !== cleanOtp) {
        return res.status(400).json({
          success: false,
          error: 'Invalid 6-digit OTP. Please check your verification email.'
        });
      }

      await otpDocRef.delete().catch(() => {});
      return res.status(200).json({ success: true, verified: true, message: 'OTP verified successfully' });
    }

    const smtpUser = String(process.env.SMTP_USER || '').trim();
    const smtpPass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '');

    if (!smtpUser || !smtpPass) {
      return res.status(500).json({
        error: 'SMTP credentials are missing',
        details: !smtpUser && !smtpPass
          ? 'Both SMTP_USER and SMTP_PASS environment variables are missing.'
          : !smtpUser
            ? 'SMTP_USER environment variable is missing.'
            : 'SMTP_PASS environment variable is missing.'
      });
    }

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();

    await otpDocRef.set({
      otp: otpCode,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000)
    });

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    });

    await transporter.verify();

    const mailOptions = {
      from: `"Campus Canteen" <${smtpUser}>`,
      to: cleanEmail,
      subject: 'Your Campus Canteen Registration OTP Code',
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; background-color: #fff9f3; color: #333;">
          <h2 style="color: #d97706;">Welcome to Canoe and Cuisine!</h2>
          <p>Please use the verification passcode below to complete your registration and activate your ₹500 starter wallet balance:</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 4px; padding: 15px; background-color: #fef3c7; border: 1px solid #f59e0b; display: inline-block; border-radius: 6px; margin: 15px 0; color: #b45309;">
            ${otpCode}
          </div>
          <p style="font-size: 12px; color: #666;">This passcode is strictly confidential and expires in 5 minutes.</p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    return res.status(200).json({ success: true, message: 'OTP sent successfully' });
  } catch (error) {
    console.error('Serverless execution failure:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
};
