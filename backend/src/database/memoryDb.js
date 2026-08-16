const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { newDb } = require('pg-mem');
const {
  snapshotExists, importSnapshot, saveMemorySnapshot, clearMemorySnapshot, SNAPSHOT_PATH,
} = require('./memorySnapshot');

let memoryPool = null;
let initialized = false;

function createMemoryDb() {
  const db = newDb({ autoCreateForeignKeyIndices: true });

  db.public.registerFunction({
    name: 'uuid_generate_v4',
    returns: 'uuid',
    implementation: uuidv4,
    impure: true,
  });

  db.public.registerFunction({
    name: 'now',
    returns: 'timestamptz',
    implementation: () => new Date(),
    impure: true,
  });

  const { Pool } = db.adapters.createPg();
  return new Pool();
}

async function runSchema(pool) {
  const schemaPath = path.join(__dirname, 'schema-memory.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  const statements = schema
    .split(';')
    .map((s) => s.replace(/--[^\n]*/g, '').trim())
    .filter((s) => s.length > 0);
  const client = await pool.connect();
  try {
    for (const stmt of statements) {
      await client.query(stmt);
    }
  } finally {
    client.release();
  }
}

async function runMemorySeed(pool) {
  const bcrypt = require('bcryptjs');
  const client = await pool.connect();
  try {
    console.log('[Memory DB] Seeding...');
    await client.query('BEGIN');

    const specs = [
      ['Cardiology', 'Heart and cardiovascular care'],
      ['Dermatology', 'Skin and hair treatments'],
      ['General Physician', 'Primary care'],
      ['Pediatrics', 'Child healthcare'],
    ];
    const specMap = {};
    for (const [name, desc] of specs) {
      const r = await client.query(
        'INSERT INTO specializations (name, description) VALUES ($1, $2) RETURNING id',
        [name, desc]
      );
      specMap[name] = r.rows[0].id;
    }

    const passwordHash = await bcrypt.hash('Password@123', 12);

    const superUser = await client.query(
      `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
       VALUES (NULL, 'super@platform.com', $1, 'super_admin', true) RETURNING id`,
      [passwordHash]
    );
    await client.query(
      'INSERT INTO admins (user_id, first_name, last_name) VALUES ($1, $2, $3)',
      [superUser.rows[0].id, 'Platform', 'Super Admin']
    );

    async function seedOneHospital(hospitalData, adminData, doctors, patients) {
      const hospital = await client.query(
        `INSERT INTO hospitals (name, slug, address, phone, email) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [hospitalData.name, hospitalData.slug, hospitalData.address, hospitalData.phone, hospitalData.email]
      );
      const hospitalId = hospital.rows[0].id;

      const dept = await client.query(
        'INSERT INTO departments (hospital_id, name) VALUES ($1, $2) RETURNING id',
        [hospitalId, 'General Medicine']
      );

      const adminUser = await client.query(
        `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
         VALUES ($1, $2, $3, 'hospital_admin', true) RETURNING id`,
        [hospitalId, adminData.email, passwordHash]
      );
      await client.query(
        'INSERT INTO admins (user_id, first_name, last_name) VALUES ($1, $2, $3)',
        [adminUser.rows[0].id, adminData.firstName, adminData.lastName]
      );

      const doctorIds = [];
      for (const doc of doctors) {
        const userRes = await client.query(
          `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
           VALUES ($1, $2, $3, 'doctor', true) RETURNING id`,
          [hospitalId, doc.email, passwordHash]
        );
        const docRes = await client.query(
          `INSERT INTO doctors (user_id, hospital_id, department_id, specialization_id, first_name, last_name,
            consultation_fee, avg_consultation_minutes, rating, total_reviews, slot_duration)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 12, 4.5, 20, 15) RETURNING id`,
          [userRes.rows[0].id, hospitalId, dept.rows[0].id, specMap[doc.spec], doc.firstName, doc.lastName, doc.fee]
        );
        doctorIds.push({ id: docRes.rows[0].id, receptionist: doc.receptionist });

        for (let day = 1; day <= 6; day++) {
          await client.query(
            `INSERT INTO doctor_schedules (doctor_id, day_of_week, is_working, morning_start, morning_end,
              lunch_start, lunch_end, evening_start, evening_end)
             VALUES ($1, $2, true, '09:00', '13:00', '13:00', '14:00', '14:00', '18:00')`,
            [docRes.rows[0].id, day]
          );
        }
      }

      for (const { id: doctorId, receptionist: rec } of doctorIds) {
        if (!rec) continue;
        const recUser = await client.query(
          `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
           VALUES ($1, $2, $3, 'receptionist', true) RETURNING id`,
          [hospitalId, rec.email, passwordHash]
        );
        await client.query(
          'INSERT INTO receptionists (user_id, hospital_id, doctor_id, first_name, last_name) VALUES ($1, $2, $3, $4, $5)',
          [recUser.rows[0].id, hospitalId, doctorId, rec.firstName, rec.lastName]
        );
      }

      const patientIds = [];
      for (const pat of patients) {
        const userRes = await client.query(
          `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
           VALUES ($1, $2, $3, 'patient', true) RETURNING id`,
          [hospitalId, pat.email, passwordHash]
        );
        const patRes = await client.query(
          `INSERT INTO patients (user_id, hospital_id, first_name, last_name, age, gender, phone, blood_group, address)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
          [userRes.rows[0].id, hospitalId, pat.firstName, pat.lastName, pat.age, pat.gender, pat.phone, pat.bloodGroup, pat.address]
        );
        patientIds.push(patRes.rows[0].id);
      }

      return { hospitalId, doctorIds, patientIds, adminUser };
    }

    const cityCare = await seedOneHospital(
      { name: 'City Care Hospital', slug: 'city-care', address: '100 Main St, Mumbai', phone: '+91-9876543210', email: 'contact@city-care.com' },
      { email: 'admin@city-care.com', firstName: 'City', lastName: 'Admin' },
      [
        { email: 'dr.john@city-care.com', firstName: 'John', lastName: 'Smith', spec: 'Cardiology', fee: 800, receptionist: { email: 'reception1@city-care.com', firstName: 'Priya', lastName: 'Sharma' } },
        { email: 'dr.sarah@city-care.com', firstName: 'Sarah', lastName: 'Johnson', spec: 'Dermatology', fee: 600, receptionist: { email: 'reception2@city-care.com', firstName: 'Anita', lastName: 'Desai' } },
      ],
      [
        { email: 'patient@city-care.com', firstName: 'Raj', lastName: 'Kumar', age: 32, gender: 'male', phone: '+91-9000000030', bloodGroup: 'B+', address: 'Mumbai' },
        { email: 'anita.mehta@city-care.com', firstName: 'Anita', lastName: 'Mehta', age: 28, gender: 'female', phone: '+91-9000000031', bloodGroup: 'A+', address: 'Mumbai' },
      ]
    );

    await seedOneHospital(
      { name: 'Metro Health Center', slug: 'metro-health', address: '200 Metro Ave, Delhi', phone: '+91-9876543211', email: 'contact@metro-health.com' },
      { email: 'admin@metro-health.com', firstName: 'Metro', lastName: 'Admin' },
      [
        { email: 'dr.alex@metro-health.com', firstName: 'Alex', lastName: 'Chen', spec: 'General Physician', fee: 500, receptionist: { email: 'reception1@metro-health.com', firstName: 'Meera', lastName: 'Patel' } },
        { email: 'dr.emily@metro-health.com', firstName: 'Emily', lastName: 'Davis', spec: 'Pediatrics', fee: 700, receptionist: { email: 'reception2@metro-health.com', firstName: 'Kavita', lastName: 'Rao' } },
      ],
      [{ email: 'patient@metro-health.com', firstName: 'Vikram', lastName: 'Singh', age: 45, gender: 'male', phone: '+91-9000000040', bloodGroup: 'O+', address: 'Delhi' }]
    );

    const today = new Date().toISOString().split('T')[0];
    const drJohn = cityCare.doctorIds[0].id;
    const drSarah = cityCare.doctorIds[1].id;
    const [raj, anita] = cityCare.patientIds;

    const apptRows = [
      [raj, drJohn, today, '09:00', 'completed', 'online', 1],
      [anita, drJohn, today, '09:30', 'waiting', 'online', 2],
      [raj, drSarah, today, '11:00', 'confirmed', 'online', 1],
    ];

    const appointmentIds = [];
    for (const [patientId, doctorId, date, time, status, type, queueNum] of apptRows) {
      const r = await client.query(
        `INSERT INTO appointments (hospital_id, patient_id, doctor_id, appointment_date, appointment_time,
          status, type, queue_number, booked_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [cityCare.hospitalId, patientId, doctorId, date, time, status, type, queueNum, cityCare.adminUser.rows[0].id]
      );
      appointmentIds.push(r.rows[0].id);
    }

    await client.query(
      `INSERT INTO queue_sessions (doctor_id, session_date, current_serving, avg_consultation_minutes)
       VALUES ($1, $2, 1, 12), ($3, $2, 0, 10)`,
      [drJohn, today, drSarah]
    );

    await client.query('COMMIT');
    console.log('[Memory DB] Seed completed with 2 hospitals + super admin.');
    console.log('[Memory DB] Credentials (Password@123): super@platform.com, admin@city-care.com, dr.john@city-care.com');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function initMemoryDatabase() {
  if (initialized) return memoryPool;

  if (process.env.MEMORY_DB_RESET === 'true') {
    clearMemorySnapshot();
  }

  memoryPool = createMemoryDb();
  console.log('[Memory DB] Running migrations...');
  await runSchema(memoryPool);
  console.log('[Memory DB] Migration completed.');

  const shouldRestore = snapshotExists() && process.env.MEMORY_DB_RESET !== 'true';
  if (shouldRestore) {
    try {
      const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
      await importSnapshot(memoryPool, snapshot);
      console.log('[Memory DB] Restored from saved snapshot (data persists across restarts).');
    } catch (err) {
      console.warn('[Memory DB] Snapshot restore failed, seeding fresh:', err.message);
      await runMemorySeed(memoryPool);
    }
  } else {
    await runMemorySeed(memoryPool);
  }

  await runPostInitMigrations(memoryPool);

  initialized = true;
  return memoryPool;
}

async function runPostInitMigrations(pool) {
  const client = await pool.connect();
  try {
    const col = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_name = 'receptionists' AND column_name = 'doctor_id'`
    );
    if (col.rows.length === 0) {
      await client.query('ALTER TABLE receptionists ADD COLUMN doctor_id UUID REFERENCES doctors(id)');
    }
    const nullDocs = await client.query('SELECT COUNT(*)::int as cnt FROM receptionists WHERE doctor_id IS NULL');
    if (nullDocs.rows[0]?.cnt > 0) {
      await client.query(
        `UPDATE receptionists SET doctor_id = (
           SELECT d.id FROM doctors d WHERE d.hospital_id = receptionists.hospital_id ORDER BY d.created_at LIMIT 1
         ) WHERE doctor_id IS NULL`
      );
    }

    const createdByCol = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_name = 'admins' AND column_name = 'created_by'`
    );
    if (createdByCol.rows.length === 0) {
      await client.query('ALTER TABLE admins ADD COLUMN created_by UUID REFERENCES users(id)');
    }

    const logoCol = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_name = 'hospitals' AND column_name = 'logo_url'`
    );
    if (logoCol.rows.length === 0) {
      await client.query('ALTER TABLE hospitals ADD COLUMN logo_url TEXT');
    }

    const signatureCol = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_name = 'doctors' AND column_name = 'signature_url'`
    );
    if (signatureCol.rows.length === 0) {
      await client.query('ALTER TABLE doctors ADD COLUMN signature_url TEXT');
    }

    const otpTable = await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_name = 'otp_verifications'`
    );
    if (otpTable.rows.length === 0) {
      await client.query(`
        CREATE TABLE otp_verifications (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          user_id UUID REFERENCES users(id),
          hospital_id UUID REFERENCES hospitals(id),
          phone VARCHAR(20) NOT NULL,
          purpose VARCHAR(30) NOT NULL,
          otp_hash VARCHAR(255) NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          attempts INT DEFAULT 0,
          verified BOOLEAN DEFAULT false,
          created_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);
    }

    const settingsCol = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_name = 'hospitals' AND column_name = 'settings'`
    );
    if (settingsCol.rows.length === 0) {
      await client.query("ALTER TABLE hospitals ADD COLUMN settings TEXT DEFAULT '{}'");
    }

    await client.query("UPDATE users SET role = 'hospital_admin' WHERE role = 'admin'");

    await ensureSuperAdmin(client);
  } catch (err) {
    console.warn('[Memory DB] Post-init migration skipped:', err.message);
  } finally {
    client.release();
  }
}

async function ensureSuperAdmin(client) {
  const bcrypt = require('bcryptjs');
  const existing = await client.query(
    "SELECT id FROM users WHERE email = 'super@platform.com' AND role = 'super_admin'"
  );
  if (existing.rows.length > 0) return;

  const passwordHash = await bcrypt.hash('Password@123', 12);
  const superUser = await client.query(
    `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
     VALUES (NULL, 'super@platform.com', $1, 'super_admin', true) RETURNING id`,
    [passwordHash]
  );
  await client.query(
    `INSERT INTO admins (user_id, first_name, last_name)
     VALUES ($1, 'Platform', 'Super Admin')
     ON CONFLICT (user_id) DO NOTHING`,
    [superUser.rows[0].id]
  );
  console.log('[Memory DB] Ensured super admin account: super@platform.com');
}

module.exports = {
  initMemoryDatabase,
  getMemoryPool: () => memoryPool,
  saveMemorySnapshot: () => saveMemorySnapshot(memoryPool),
  async bootstrapDevAccounts() {
    const pool = memoryPool || (await initMemoryDatabase());
    await runPostInitMigrations(pool);
  },
};
