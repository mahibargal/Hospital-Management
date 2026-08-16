const jwt = require('jsonwebtoken');
const { query } = require('../config/db');
const jwtConfig = require('../config/jwt');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, jwtConfig.secret);

    const result = await query(
      `SELECT u.id, u.email, u.role, u.is_active, u.hospital_id,
              h.slug as hospital_slug, h.name as hospital_name,
              p.id as profile_id, d.id as doctor_id, pt.id as patient_id,
              r.id as receptionist_id, r.doctor_id as assigned_doctor_id
       FROM users u
       LEFT JOIN hospitals h ON h.id = u.hospital_id
       LEFT JOIN doctors d ON d.user_id = u.id
       LEFT JOIN patients pt ON pt.user_id = u.id
       LEFT JOIN receptionists r ON r.user_id = u.id
       LEFT JOIN admins p ON p.user_id = u.id
       WHERE u.id = $1`,
      [decoded.userId]
    );

    if (result.rows.length === 0 || !result.rows[0].is_active) {
      return res.status(401).json({ success: false, message: 'Invalid or inactive account' });
    }

    req.user = result.rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
};

const authorize = (...roles) => (req, res, next) => {
  const userRole = req.user?.role === 'admin' ? 'hospital_admin' : req.user?.role;
  const allowed = roles.flat().map((r) => (r === 'admin' ? 'hospital_admin' : r));
  if (!req.user || !allowed.includes(userRole)) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }
  next();
};

const optionalAuthenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return next();

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, jwtConfig.secret);

    const result = await query(
      `SELECT u.id, u.email, u.role, u.is_active, u.hospital_id,
              h.slug as hospital_slug, h.name as hospital_name,
              p.id as profile_id, d.id as doctor_id, pt.id as patient_id,
              r.id as receptionist_id, r.doctor_id as assigned_doctor_id
       FROM users u
       LEFT JOIN hospitals h ON h.id = u.hospital_id
       LEFT JOIN doctors d ON d.user_id = u.id
       LEFT JOIN patients pt ON pt.user_id = u.id
       LEFT JOIN receptionists r ON r.user_id = u.id
       LEFT JOIN admins p ON p.user_id = u.id
       WHERE u.id = $1`,
      [decoded.userId]
    );

    if (result.rows.length > 0 && result.rows[0].is_active) {
      req.user = result.rows[0];
    }
  } catch {
    // Ignore invalid tokens on public routes
  }
  next();
};

module.exports = { authenticate, authorize, optionalAuthenticate };
