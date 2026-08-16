const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { query } = require('../config/db');

const OTP_EXPIRY_MINUTES = 5;
const OTP_RESEND_SECONDS = 60;
const MAX_VERIFY_ATTEMPTS = 5;

const RECEPTIONIST_INACTIVE_MESSAGE =
  'Your account is currently inactive. Please ask your doctor or hospital admin to activate it.';

const ROLE_LABELS = {
  patient: 'patient',
  doctor: 'doctor',
  receptionist: 'receptionist',
  hospital_admin: 'admin',
};

const ROLE_QUERIES = {
  patient: `SELECT u.*, p.phone as profile_phone
    FROM users u
    JOIN patients p ON p.user_id = u.id
    WHERE u.role = 'patient' AND u.hospital_id = $1 AND u.is_active = true AND p.phone IS NOT NULL`,
  doctor: `SELECT u.*, d.phone as profile_phone
    FROM users u
    JOIN doctors d ON d.user_id = u.id
    WHERE u.role = 'doctor' AND u.hospital_id = $1 AND u.is_active = true AND d.phone IS NOT NULL`,
  receptionist: `SELECT u.*, r.phone as profile_phone
    FROM users u
    JOIN receptionists r ON r.user_id = u.id
    WHERE u.role = 'receptionist' AND u.hospital_id = $1 AND u.is_active = true AND r.phone IS NOT NULL`,
  hospital_admin: `SELECT u.*, a.phone as profile_phone
    FROM users u
    JOIN admins a ON a.user_id = u.id
    WHERE u.role IN ('hospital_admin', 'admin') AND u.hospital_id = $1 AND u.is_active = true AND a.phone IS NOT NULL`,
};

function normalizePhone(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function normalizeRole(role) {
  if (role === 'admin') return 'hospital_admin';
  return role;
}

function phonesMatch(stored, provided) {
  const a = normalizePhone(stored);
  const b = normalizePhone(provided);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 10 && b.length >= 10) {
    return a.slice(-10) === b.slice(-10);
  }
  return a.endsWith(b) || b.endsWith(a);
}

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

async function hashOtp(otp) {
  return bcrypt.hash(String(otp), 10);
}

async function findUserByPhone(hospitalId, phone, role) {
  const normalizedRole = normalizeRole(role);
  const sql = ROLE_QUERIES[normalizedRole];
  if (!sql) return null;

  const result = await query(sql, [hospitalId]);
  return result.rows.find((row) => phonesMatch(row.profile_phone, phone)) || null;
}

async function findInactiveReceptionistByPhone(hospitalId, phone) {
  const result = await query(
    `SELECT u.*, r.phone as profile_phone
     FROM users u
     JOIN receptionists r ON r.user_id = u.id
     WHERE u.role = 'receptionist' AND u.hospital_id = $1 AND u.is_active = false AND r.phone IS NOT NULL`,
    [hospitalId]
  );
  return result.rows.find((row) => phonesMatch(row.profile_phone, phone)) || null;
}

async function getRecentOtp(phone, purpose, hospitalId) {
  const normalizedPhone = normalizePhone(phone);
  const result = await query(
    `SELECT *
     FROM otp_verifications
     WHERE phone = $1 AND purpose = $2 AND hospital_id = $3 AND verified = false
     ORDER BY created_at DESC
     LIMIT 1`,
    [normalizedPhone, purpose, hospitalId]
  );
  return result.rows[0] || null;
}

function assertUserRole(user, role) {
  if (!role) return;
  const expected = normalizeRole(role);
  const actual = user.role === 'admin' ? 'hospital_admin' : user.role;
  if (actual !== expected) {
    throw Object.assign(new Error('OTP does not match the selected role tab'), { status: 403 });
  }
}

async function sendOtp({ hospitalId, phone, purpose, role }) {
  const normalizedRole = normalizeRole(role);
  if (!ROLE_QUERIES[normalizedRole]) {
    throw Object.assign(new Error('OTP is not supported for this role'), { status: 400 });
  }

  const normalizedPhone = normalizePhone(phone);
  if (normalizedPhone.length < 10) {
    throw Object.assign(new Error('Enter a valid 10-digit mobile number'), { status: 400 });
  }

  const user = await findUserByPhone(hospitalId, phone, normalizedRole);
  if (!user) {
    if (normalizedRole === 'receptionist') {
      const inactive = await findInactiveReceptionistByPhone(hospitalId, phone);
      if (inactive) {
        throw Object.assign(new Error(RECEPTIONIST_INACTIVE_MESSAGE), { status: 403 });
      }
    }
    const label = ROLE_LABELS[normalizedRole] || normalizedRole;
    throw Object.assign(
      new Error(`No ${label} account found with this mobile number at this hospital`),
      { status: 404 }
    );
  }

  const recent = await getRecentOtp(normalizedPhone, purpose, hospitalId);
  if (recent) {
    const secondsSince = (Date.now() - new Date(recent.created_at).getTime()) / 1000;
    if (secondsSince < OTP_RESEND_SECONDS) {
      const wait = Math.ceil(OTP_RESEND_SECONDS - secondsSince);
      throw Object.assign(new Error(`Please wait ${wait} seconds before requesting a new OTP`), { status: 429 });
    }
  }

  const otp = generateOtpCode();
  const otpHash = await hashOtp(otp);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await query(
    `INSERT INTO otp_verifications (user_id, hospital_id, phone, purpose, otp_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [user.id, hospitalId, normalizedPhone, purpose, otpHash, expiresAt]
  );

  const smsService = require('./smsService');
  const smsResult = await smsService.sendSms({ phone, otp, purpose });

  return {
    userId: user.id,
    expiresIn: OTP_EXPIRY_MINUTES * 60,
    deliveryMode: smsResult.deliveryMode,
    maskedPhone: smsResult.maskedPhone,
    devOtp: smsResult.devOtp || (smsResult.deliveryMode === 'console' ? otp : undefined),
  };
}

async function verifyOtp({ hospitalId, phone, purpose, otp, role }) {
  const normalizedPhone = normalizePhone(phone);
  const record = await getRecentOtp(normalizedPhone, purpose, hospitalId);

  if (!record) {
    throw Object.assign(new Error('OTP expired or not found. Request a new one.'), { status: 400 });
  }

  if (new Date(record.expires_at) < new Date()) {
    throw Object.assign(new Error('OTP has expired. Request a new one.'), { status: 400 });
  }

  if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
    throw Object.assign(new Error('Too many incorrect attempts. Request a new OTP.'), { status: 429 });
  }

  const valid = await bcrypt.compare(String(otp), record.otp_hash);
  if (!valid) {
    await query('UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1', [record.id]);
    throw Object.assign(new Error('Invalid OTP. Please try again.'), { status: 400 });
  }

  await query('UPDATE otp_verifications SET verified = true WHERE id = $1', [record.id]);

  const userResult = await query('SELECT * FROM users WHERE id = $1', [record.user_id]);
  if (userResult.rows.length === 0) {
    throw Object.assign(new Error('Account not found'), { status: 404 });
  }

  const user = userResult.rows[0];
  if (!user.is_active) {
    if (user.role === 'receptionist') {
      throw Object.assign(new Error(RECEPTIONIST_INACTIVE_MESSAGE), { status: 403 });
    }
    throw Object.assign(new Error('Account not found'), { status: 404 });
  }

  assertUserRole(user, role);
  return user;
}

module.exports = {
  sendOtp,
  verifyOtp,
  findUserByPhone,
  normalizePhone,
  phonesMatch,
  normalizeRole,
};
