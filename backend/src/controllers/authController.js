const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../config/db');
const jwtConfig = require('../config/jwt');
const { asyncHandler } = require('../middleware/errorHandler');

const generateToken = (userId) => jwt.sign({ userId }, jwtConfig.secret, { expiresIn: jwtConfig.expiresIn });

const RECEPTIONIST_INACTIVE_MESSAGE =
  'Your account is currently inactive. Please ask your doctor or hospital admin to activate it.';

function inactiveReceptionistResponse(res) {
  return res.status(403).json({ success: false, message: RECEPTIONIST_INACTIVE_MESSAGE });
}

function normalizePhone(phone) {
  return String(phone || '').replace(/\D/g, '');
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

function validatePhoneFormat(phone) {
  const normalized = normalizePhone(phone);
  if (!normalized) return 'Mobile number is required';
  if (normalized.length < 10) return 'Enter a valid 10-digit mobile number';
  return null;
}

async function findPatientByPhone(hospitalId, phone) {
  const result = await query(
    'SELECT phone FROM patients WHERE hospital_id = $1 AND phone IS NOT NULL',
    [hospitalId]
  );
  return result.rows.find((row) => phonesMatch(row.phone, phone)) || null;
}

async function getProfilePhone(userId, role) {
  if (role === 'patient') {
    const r = await query('SELECT phone FROM patients WHERE user_id = $1', [userId]);
    return r.rows[0]?.phone;
  }
  if (role === 'doctor') {
    const r = await query('SELECT phone FROM doctors WHERE user_id = $1', [userId]);
    return r.rows[0]?.phone;
  }
  if (role === 'receptionist') {
    const r = await query('SELECT phone FROM receptionists WHERE user_id = $1', [userId]);
    return r.rows[0]?.phone;
  }
  if (role === 'hospital_admin' || role === 'super_admin' || role === 'admin') {
    const r = await query('SELECT phone FROM admins WHERE user_id = $1', [userId]);
    return r.rows[0]?.phone;
  }
  return null;
}

function validateNewPassword(newPassword, confirmPassword) {
  if (!newPassword || String(newPassword).length < 6) {
    return 'Password must be at least 6 characters';
  }
  if (confirmPassword != null && newPassword !== confirmPassword) {
    return 'Passwords do not match';
  }
  return null;
}

const getHospitalInfo = async (hospitalId) => {
  if (!hospitalId) return { hospitalSlug: null, hospitalName: null };
  const r = await query('SELECT slug, name FROM hospitals WHERE id = $1', [hospitalId]);
  return r.rows[0]
    ? { hospitalSlug: r.rows[0].slug, hospitalName: r.rows[0].name }
    : { hospitalSlug: null, hospitalName: null };
};

const formatUserResponse = async (user, profile) => {
  const hospital = await getHospitalInfo(user.hospital_id);
  return {
    id: user.id,
    email: user.email,
    role: user.role === 'admin' ? 'hospital_admin' : user.role,
    hospitalId: user.hospital_id,
    hospitalSlug: hospital.hospitalSlug,
    hospitalName: hospital.hospitalName,
    profile,
  };
};

const getProfileByRole = async (user) => {
  const role = user.role === 'admin' ? 'hospital_admin' : user.role;
  const { id: userId } = user;
  let profile = null;

  if (role === 'doctor') {
    const r = await query(
      `SELECT d.*, s.name as specialization_name, dept.name as department_name
       FROM doctors d
       LEFT JOIN specializations s ON s.id = d.specialization_id
       LEFT JOIN departments dept ON dept.id = d.department_id
       WHERE d.user_id = $1`,
      [userId]
    );
    profile = r.rows[0];
  } else if (role === 'patient') {
    const r = await query('SELECT * FROM patients WHERE user_id = $1', [userId]);
    profile = r.rows[0];
  } else if (role === 'receptionist') {
    const r = await query(
      `SELECT r.*, d.first_name as doctor_first, d.last_name as doctor_last, d.specialization_id,
              s.name as specialization
       FROM receptionists r
       LEFT JOIN doctors d ON d.id = r.doctor_id
       LEFT JOIN specializations s ON s.id = d.specialization_id
       WHERE r.user_id = $1`,
      [userId]
    );
    profile = r.rows[0];
  } else if (role === 'hospital_admin' || role === 'super_admin') {
    const r = await query('SELECT * FROM admins WHERE user_id = $1', [userId]);
    profile = r.rows[0];
  }
  return profile;
};

exports.register = asyncHandler(async (req, res) => {
  const { email, password, role, hospitalId, hospitalSlug, profile } = req.body;

  if (role !== 'patient') {
    return res.status(400).json({ success: false, message: 'Registration allowed for patients only' });
  }

  if (!email?.trim()) {
    return res.status(400).json({ success: false, message: 'Email is required' });
  }

  const phoneError = validatePhoneFormat(profile?.phone);
  if (phoneError) {
    return res.status(400).json({ success: false, message: phoneError });
  }

  let resolvedHospitalId = hospitalId;
  if (hospitalSlug) {
    const h = await query('SELECT id FROM hospitals WHERE slug = $1 AND is_active = true', [hospitalSlug]);
    if (h.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Hospital not found' });
    }
    resolvedHospitalId = h.rows[0].id;
  }
  if (!resolvedHospitalId) {
    return res.status(400).json({ success: false, message: 'Hospital is required' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await query(
    'SELECT id FROM users WHERE LOWER(email) = $1 AND hospital_id = $2',
    [normalizedEmail, resolvedHospitalId]
  );
  if (existing.rows.length > 0) {
    return res.status(409).json({ success: false, message: 'Email already registered' });
  }

  const existingPhone = await findPatientByPhone(resolvedHospitalId, profile.phone);
  if (existingPhone) {
    return res.status(409).json({ success: false, message: 'Mobile number already registered' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userResult = await query(
    `INSERT INTO users (hospital_id, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, email, role, hospital_id`,
    [resolvedHospitalId, normalizedEmail, passwordHash, role]
  );
  const user = userResult.rows[0];

  await query(
    `INSERT INTO patients (user_id, hospital_id, first_name, last_name, age, gender, phone, address, blood_group, medical_history)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [user.id, resolvedHospitalId, profile.firstName, profile.lastName, profile.age, profile.gender,
      profile.phone.trim(), profile.address, profile.bloodGroup, profile.medicalHistory]
  );

  const token = generateToken(user.id);
  const fullProfile = await getProfileByRole(user);

  res.status(201).json({
    success: true,
    data: { token, user: await formatUserResponse(user, fullProfile) },
  });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password, role, hospitalSlug } = req.body;
  const normalizedRole = role === 'admin' ? 'hospital_admin' : role;

  if (normalizedRole !== 'super_admin' && !hospitalSlug) {
    return res.status(400).json({ success: false, message: 'Hospital is required for login' });
  }

  let hospitalId = null;
  if (hospitalSlug && normalizedRole !== 'super_admin') {
    const h = await query('SELECT id FROM hospitals WHERE slug = $1 AND is_active = true', [hospitalSlug]);
    if (h.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Hospital not found' });
    }
    hospitalId = h.rows[0].id;
  }

  let userQuery = 'SELECT u.*, h.slug as hospital_slug FROM users u LEFT JOIN hospitals h ON h.id = u.hospital_id WHERE LOWER(u.email) = LOWER($1)';
  const params = [email.trim()];
  if (role) {
    if (normalizedRole === 'hospital_admin') {
      userQuery += " AND u.role IN ('hospital_admin', 'admin')";
    } else {
      params.push(normalizedRole);
      userQuery += ` AND u.role = $${params.length}`;
    }
  }
  if (hospitalId) {
    params.push(hospitalId);
    userQuery += ` AND u.hospital_id = $${params.length}`;
  }

  const result = await query(userQuery, params);
  if (result.rows.length === 0) {
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  }

  const user = result.rows[0];

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  }

  if (!user.is_active) {
    if (user.role === 'receptionist') {
      return inactiveReceptionistResponse(res);
    }
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  }

  await query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]);
  const profile = await getProfileByRole(user);
  const token = generateToken(user.id);

  res.json({
    success: true,
    data: {
      token,
      user: await formatUserResponse(user, profile),
    },
  });
});

exports.me = asyncHandler(async (req, res) => {
  const profile = await getProfileByRole(req.user);
  res.json({
    success: true,
    data: await formatUserResponse(req.user, profile),
  });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body;

  if (!currentPassword) {
    return res.status(400).json({ success: false, message: 'Current password is required' });
  }

  const passwordError = validateNewPassword(newPassword, confirmPassword);
  if (passwordError) {
    return res.status(400).json({ success: false, message: passwordError });
  }

  const result = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (result.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  const valid = await bcrypt.compare(currentPassword, result.rows[0].password_hash);
  if (!valid) {
    return res.status(400).json({ success: false, message: 'Current password is incorrect' });
  }

  const sameAsOld = await bcrypt.compare(newPassword, result.rows[0].password_hash);
  if (sameAsOld) {
    return res.status(400).json({ success: false, message: 'New password must be different from current password' });
  }

  const hash = await bcrypt.hash(newPassword, 12);
  await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [hash, req.user.id]);
  res.json({ success: true, message: 'Password updated successfully' });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const { email, password, confirmPassword, role, hospitalSlug, phone } = req.body;
  const normalizedRole = role === 'admin' ? 'hospital_admin' : role;

  if (!email?.trim()) {
    return res.status(400).json({ success: false, message: 'Email is required' });
  }

  const passwordError = validateNewPassword(password, confirmPassword);
  if (passwordError) {
    return res.status(400).json({ success: false, message: passwordError });
  }

  if (normalizedRole !== 'super_admin' && !hospitalSlug) {
    return res.status(400).json({ success: false, message: 'Hospital is required' });
  }

  let hospitalId = null;
  if (hospitalSlug && normalizedRole !== 'super_admin') {
    const h = await query('SELECT id FROM hospitals WHERE slug = $1 AND is_active = true', [hospitalSlug]);
    if (h.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Hospital not found' });
    }
    hospitalId = h.rows[0].id;
  }

  let userQuery = 'SELECT u.* FROM users u WHERE LOWER(u.email) = LOWER($1) AND u.is_active = true';
  const params = [email.trim()];
  if (normalizedRole) {
    if (normalizedRole === 'hospital_admin') {
      userQuery += " AND u.role IN ('hospital_admin', 'admin')";
    } else {
      params.push(normalizedRole);
      userQuery += ` AND u.role = $${params.length}`;
    }
  }
  if (hospitalId) {
    params.push(hospitalId);
    userQuery += ` AND u.hospital_id = $${params.length}`;
  }

  const result = await query(userQuery, params);
  if (result.rows.length === 0) {
    const roleLabel = normalizedRole
      ? normalizedRole.replace('_', ' ')
      : 'selected';
    return res.status(404).json({
      success: false,
      message: `No ${roleLabel} account found with this email at this hospital. Check your email and selected role tab.`,
    });
  }

  const user = result.rows[0];
  const profilePhone = await getProfilePhone(user.id, user.role === 'admin' ? 'hospital_admin' : user.role);

  if (profilePhone) {
    if (!phone?.trim()) {
      return res.status(400).json({ success: false, message: 'Registered phone number is required to reset password' });
    }
    if (!phonesMatch(profilePhone, phone)) {
      return res.status(400).json({ success: false, message: 'Phone number does not match our records' });
    }
  } else if (normalizedRole !== 'super_admin') {
    return res.status(400).json({
      success: false,
      message: 'No phone on file for this account. Contact your hospital admin to reset your password.',
    });
  }

  const hash = await bcrypt.hash(password, 12);
  await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [hash, user.id]);

  res.json({ success: true, message: 'Password reset successfully. You can sign in with your new password.' });
});

exports.sendOtp = asyncHandler(async (req, res) => {
  const otpService = require('../services/otpService');
  const { phone, purpose, hospitalSlug, role } = req.body;

  if (!phone?.trim()) {
    return res.status(400).json({ success: false, message: 'Mobile number is required' });
  }
  if (!role) {
    return res.status(400).json({ success: false, message: 'Role is required' });
  }
  if (!['login', 'reset_password'].includes(purpose)) {
    return res.status(400).json({ success: false, message: 'Invalid OTP purpose' });
  }
  if (!hospitalSlug) {
    return res.status(400).json({ success: false, message: 'Hospital is required' });
  }

  const hospital = await query('SELECT id FROM hospitals WHERE slug = $1 AND is_active = true', [hospitalSlug]);
  if (hospital.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Hospital not found' });
  }

  const result = await otpService.sendOtp({
    hospitalId: hospital.rows[0].id,
    phone: phone.trim(),
    purpose,
    role,
  });

  res.json({
    success: true,
    message: result.deliveryMode === 'sms'
      ? `OTP sent to mobile number ending ${result.maskedPhone}`
      : 'OTP generated. SMS is not configured — use the code shown on screen.',
    data: {
      expiresIn: result.expiresIn,
      deliveryMode: result.deliveryMode,
      maskedPhone: result.maskedPhone,
      ...(result.devOtp ? { devOtp: result.devOtp } : {}),
    },
  });
});

exports.loginWithOtp = asyncHandler(async (req, res) => {
  const otpService = require('../services/otpService');
  const { phone, otp, hospitalSlug, role } = req.body;

  if (!phone?.trim() || !otp?.trim()) {
    return res.status(400).json({ success: false, message: 'Mobile number and OTP are required' });
  }
  if (!role) {
    return res.status(400).json({ success: false, message: 'Role is required' });
  }
  if (!hospitalSlug) {
    return res.status(400).json({ success: false, message: 'Hospital is required' });
  }

  const hospital = await query('SELECT id FROM hospitals WHERE slug = $1 AND is_active = true', [hospitalSlug]);
  if (hospital.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Hospital not found' });
  }

  const user = await otpService.verifyOtp({
    hospitalId: hospital.rows[0].id,
    phone: phone.trim(),
    purpose: 'login',
    otp: otp.trim(),
    role,
  });

  await query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]);
  const profile = await getProfileByRole(user);
  const token = generateToken(user.id);

  res.json({
    success: true,
    data: {
      token,
      user: await formatUserResponse(user, profile),
    },
  });
});

exports.resetPasswordWithOtp = asyncHandler(async (req, res) => {
  const otpService = require('../services/otpService');
  const { phone, otp, password, confirmPassword, hospitalSlug, role } = req.body;

  if (!phone?.trim() || !otp?.trim()) {
    return res.status(400).json({ success: false, message: 'Mobile number and OTP are required' });
  }
  if (!role) {
    return res.status(400).json({ success: false, message: 'Role is required' });
  }

  const passwordError = validateNewPassword(password, confirmPassword);
  if (passwordError) {
    return res.status(400).json({ success: false, message: passwordError });
  }
  if (!hospitalSlug) {
    return res.status(400).json({ success: false, message: 'Hospital is required' });
  }

  const hospital = await query('SELECT id FROM hospitals WHERE slug = $1 AND is_active = true', [hospitalSlug]);
  if (hospital.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Hospital not found' });
  }

  const user = await otpService.verifyOtp({
    hospitalId: hospital.rows[0].id,
    phone: phone.trim(),
    purpose: 'reset_password',
    otp: otp.trim(),
    role,
  });

  const hash = await bcrypt.hash(password, 12);
  await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [hash, user.id]);

  res.json({ success: true, message: 'Password reset successfully. You can sign in with your new password.' });
});
