const { query } = require('../config/db');

const resolveTenant = async (req, res, next) => {
  const slug = req.headers['x-hospital-slug'] || req.body?.hospitalSlug || req.params?.slug;
  if (!slug) return next();

  const result = await query(
    'SELECT id, name, slug, logo_url FROM hospitals WHERE slug = $1 AND is_active = true',
    [slug]
  );
  if (result.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Hospital not found' });
  }
  req.tenant = result.rows[0];
  next();
};

const requireTenant = (req, res, next) => {
  if (!req.tenant) {
    return res.status(400).json({ success: false, message: 'Hospital context required' });
  }
  next();
};

const verifyTenantAccess = (req, res, next) => {
  if (req.user?.role === 'super_admin') return next();
  if (!req.tenant || req.user.hospital_id !== req.tenant.id) {
    return res.status(403).json({ success: false, message: 'Access denied for this hospital' });
  }
  next();
};

const resolveHospitalId = (req) => {
  if (req.tenant?.id) return req.tenant.id;
  if (req.user?.hospital_id) return req.user.hospital_id;
  return null;
};

module.exports = { resolveTenant, requireTenant, verifyTenantAccess, resolveHospitalId };
