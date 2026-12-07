const nodemailer = require('nodemailer');

const CAMPUS_EMAIL_REGEX = /^[a-z0-9._%+-]+@vishnu\.edu\.in$/i;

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

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
    const email = String(body.email || '').trim().toLowerCase();
    const name = body.name ? String(body.name).trim() : '';
    const campusId = body.campusId ? String(body.campusId).trim() : '';
    const otp = String(body.otp || '').trim();

    if (!email || !/^\d{6}$/.test(otp)) {
      return sendJson(res, 400, { ok: false, error: 'Valid email and 6-digit OTP are required.' });
    }

    if (!CAMPUS_EMAIL_REGEX.test(email)) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Registration is restricted to @vishnu.edu.in campus email addresses.'
      });
    }

    const smtpUser = process.env.SMTP_USER || '';
    const smtpPass = process.env.SMTP_PASS || '';

    if (!smtpUser || !smtpPass) {
      console.log(
        `[Gmail SMTP Placeholder] Set SMTP_USER & SMTP_PASS to send live email | To: ${email} | ID: ${campusId} | OTP: ${otp}`
      );
      return sendJson(res, 200, {
        ok: true,
        mode: 'placeholder',
        to: email,
        message: `SMTP_USER / SMTP_PASS not set; OTP for ${email} logged on server.`
      });
    }

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    });

    const safeName = escapeHtml(name || campusId || 'Campus Member');
    const safeCampusId = escapeHtml(campusId || 'N/A');
    const safeOtp = escapeHtml(otp);

    const info = await transporter.sendMail({
      from: `"Canoe and Cuisine · SVES" <${smtpUser}>`,
      to: email,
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

    return sendJson(res, 200, {
      ok: true,
      mode: 'smtp',
      messageId: info && info.messageId ? info.messageId : null,
      to: email,
      message: `Verification OTP email sent to ${email} via Gmail SMTP.`
    });
  } catch (err) {
    console.error('Failed to handle /api/send-otp:', err);
    return sendJson(res, 500, {
      ok: false,
      error: err && err.message ? err.message : 'Failed to send OTP email.'
    });
  }
};
