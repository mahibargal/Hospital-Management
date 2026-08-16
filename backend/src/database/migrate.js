const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

const DEMO_EMAILS = [
  'super@platform.com',
  'admin@city-care.com',
  'admin@metro-health.com',
  'dr.john@city-care.com',
  'dr.sarah@city-care.com',
  'reception1@city-care.com',
  'reception2@city-care.com',
  'patient@city-care.com',
  'anita.mehta@city-care.com',
  'rohit.patel@city-care.com',
  'dr.alex@metro-health.com',
  'dr.emily@metro-health.com',
  'reception1@metro-health.com',
  'reception2@metro-health.com',
  'patient@metro-health.com',
];

async function migrate() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');

  const client = await pool.connect();
  try {
    console.log('Running database migrations...');
    await client.query(schema);
    await client.query(`
      DROP INDEX IF EXISTS idx_appointments_active_slot;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_active_slot
        ON appointments (doctor_id, appointment_date, appointment_time)
        WHERE status NOT IN ('cancelled', 'skipped', 'no_show', 'completed');
      CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_appointment ON invoices(appointment_id) WHERE appointment_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_prescriptions_appointment ON prescriptions(appointment_id) WHERE appointment_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_visits_appointment ON visits(appointment_id) WHERE appointment_id IS NOT NULL;
      ALTER TABLE doctors ADD COLUMN IF NOT EXISTS signature_url TEXT;
      ALTER TABLE hospitals ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{}';
      CREATE TABLE IF NOT EXISTS otp_verifications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        hospital_id UUID REFERENCES hospitals(id) ON DELETE CASCADE,
        phone VARCHAR(20) NOT NULL,
        purpose VARCHAR(30) NOT NULL CHECK (purpose IN ('login', 'reset_password')),
        otp_hash VARCHAR(255) NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        attempts INT DEFAULT 0,
        verified BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_otp_verifications_lookup
        ON otp_verifications (phone, purpose, hospital_id, created_at DESC);
      UPDATE doctors SET phone = '+91-9000000011' WHERE phone IS NULL AND user_id IN (
        SELECT u.id FROM users u JOIN hospitals h ON h.id = u.hospital_id
        WHERE u.email = 'dr.john@city-care.com' AND h.slug = 'city-care'
      );
      UPDATE doctors SET phone = '+91-9000000012' WHERE phone IS NULL AND user_id IN (
        SELECT u.id FROM users u JOIN hospitals h ON h.id = u.hospital_id
        WHERE u.email = 'dr.sarah@city-care.com' AND h.slug = 'city-care'
      );
      UPDATE doctors SET phone = '+91-9000000013' WHERE phone IS NULL AND user_id IN (
        SELECT u.id FROM users u JOIN hospitals h ON h.id = u.hospital_id
        WHERE u.email = 'dr.alex@metro-health.com' AND h.slug = 'metro-health'
      );
      UPDATE doctors SET phone = '+91-9000000014' WHERE phone IS NULL AND user_id IN (
        SELECT u.id FROM users u JOIN hospitals h ON h.id = u.hospital_id
        WHERE u.email = 'dr.emily@metro-health.com' AND h.slug = 'metro-health'
      );
      UPDATE receptionists SET phone = '+91-9000000021' WHERE phone IS NULL AND user_id IN (
        SELECT u.id FROM users u WHERE u.email = 'reception1@city-care.com'
      );
      UPDATE receptionists SET phone = '+91-9000000022' WHERE phone IS NULL AND user_id IN (
        SELECT u.id FROM users u WHERE u.email = 'reception2@city-care.com'
      );
      UPDATE receptionists SET phone = '+91-9000000023' WHERE phone IS NULL AND user_id IN (
        SELECT u.id FROM users u WHERE u.email = 'reception1@metro-health.com'
      );
      UPDATE receptionists SET phone = '+91-9000000024' WHERE phone IS NULL AND user_id IN (
        SELECT u.id FROM users u WHERE u.email = 'reception2@metro-health.com'
      );
    `);
    const demoPasswordHash = await bcrypt.hash('Password@123', 12);
    await client.query(
      `UPDATE users SET password_hash = $1, updated_at = NOW()
       WHERE LOWER(email) = ANY($2::text[])`,
      [demoPasswordHash, DEMO_EMAILS.map((email) => email.toLowerCase())]
    );
    console.log('Demo account passwords reset to Password@123');
    console.log('Migration completed successfully.');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
