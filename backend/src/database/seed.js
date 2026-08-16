const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

async function seedHospital(client, passwordHash, hospitalData, adminData, doctors, patients) {
  const { name, slug, address, phone, email } = hospitalData;
  const hospital = await client.query(
    `INSERT INTO hospitals (name, slug, address, phone, email)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [name, slug, address, phone, email]
  );
  const hospitalId = hospital.rows[0].id;

  const deptResult = await client.query(
    `INSERT INTO departments (hospital_id, name, description)
     VALUES ($1, 'General Medicine', 'Primary healthcare department')
     RETURNING id`,
    [hospitalId]
  );
  let deptId = deptResult.rows[0]?.id;
  if (!deptId) {
    const existing = await client.query('SELECT id FROM departments WHERE hospital_id = $1 LIMIT 1', [hospitalId]);
    deptId = existing.rows[0].id;
  }

  const specResult = await client.query('SELECT id, name FROM specializations');
  const specMap = Object.fromEntries(specResult.rows.map((r) => [r.name, r.id]));

  const adminUser = await client.query(
    `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
     VALUES ($1, $2, $3, 'hospital_admin', true)
     ON CONFLICT (hospital_id, email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'hospital_admin'
     RETURNING id`,
    [hospitalId, adminData.email, passwordHash]
  );
  await client.query(
    `INSERT INTO admins (user_id, first_name, last_name, phone)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id) DO NOTHING`,
    [adminUser.rows[0].id, adminData.firstName, adminData.lastName, adminData.phone || null]
  );

  const doctorIds = [];
  for (let i = 0; i < doctors.length; i++) {
    const doc = doctors[i];
    const userRes = await client.query(
      `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
       VALUES ($1, $2, $3, 'doctor', true)
       ON CONFLICT (hospital_id, email) DO UPDATE SET password_hash = EXCLUDED.password_hash
       RETURNING id`,
      [hospitalId, doc.email, passwordHash]
    );
    const docRes = await client.query(
      `INSERT INTO doctors (user_id, hospital_id, department_id, specialization_id, first_name, last_name,
        phone, qualification, bio, experience_years, consultation_fee, avg_consultation_minutes, rating, total_reviews, slot_duration)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'MBBS, MD', $8, $9, $10, $11, $12, $13, 15)
       ON CONFLICT (user_id) DO UPDATE SET consultation_fee = EXCLUDED.consultation_fee, bio = EXCLUDED.bio, phone = EXCLUDED.phone
       RETURNING id`,
      [
        userRes.rows[0].id, hospitalId, deptId, specMap[doc.spec],
        doc.firstName, doc.lastName, doc.phone || null, doc.bio || null, 5 + i, doc.fee, 12, 4.5 + i * 0.1, 20 + i * 5,
      ]
    );
    doctorIds.push({ id: docRes.rows[0].id, receptionist: doc.receptionist });

    for (let day = 1; day <= 6; day++) {
      await client.query(
        `INSERT INTO doctor_schedules (doctor_id, day_of_week, is_working, morning_start, morning_end,
          lunch_start, lunch_end, evening_start, evening_end)
         VALUES ($1, $2, true, '09:00', '13:00', '13:00', '14:00', '14:00', '18:00')
         ON CONFLICT (doctor_id, day_of_week) DO NOTHING`,
        [docRes.rows[0].id, day]
      );
    }
  }

  for (const { id: doctorId, receptionist: rec } of doctorIds) {
    if (!rec) continue;
    const recUser = await client.query(
      `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
       VALUES ($1, $2, $3, 'receptionist', true)
       ON CONFLICT (hospital_id, email) DO UPDATE SET password_hash = EXCLUDED.password_hash
       RETURNING id`,
      [hospitalId, rec.email, passwordHash]
    );
    await client.query(
      `INSERT INTO receptionists (user_id, hospital_id, doctor_id, first_name, last_name, phone)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id) DO UPDATE SET doctor_id = EXCLUDED.doctor_id, phone = EXCLUDED.phone`,
      [recUser.rows[0].id, hospitalId, doctorId, rec.firstName, rec.lastName, rec.phone || null]
    );
  }

  for (const pat of patients) {
    const userRes = await client.query(
      `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
       VALUES ($1, $2, $3, 'patient', true)
       ON CONFLICT (hospital_id, email) DO UPDATE SET password_hash = EXCLUDED.password_hash
       RETURNING id`,
      [hospitalId, pat.email, passwordHash]
    );
    await client.query(
      `INSERT INTO patients (user_id, hospital_id, first_name, last_name, age, gender, phone, blood_group, address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (user_id) DO UPDATE SET first_name = EXCLUDED.first_name`,
      [userRes.rows[0].id, hospitalId, pat.firstName, pat.lastName, pat.age, pat.gender, pat.phone, pat.bloodGroup, pat.address]
    );
  }

  for (const { id: doctorId } of doctorIds) {
    for (const [threshold, discount] of [[5, 10], [10, 20]]) {
      await client.query(
        `INSERT INTO loyalty_rules (hospital_id, doctor_id, visit_threshold, discount_percent)
         SELECT $1, $2, $3, $4 WHERE NOT EXISTS (
           SELECT 1 FROM loyalty_rules WHERE hospital_id = $1 AND doctor_id = $2 AND visit_threshold = $3
         )`,
        [hospitalId, doctorId, threshold, discount]
      );
    }
  }

  return hospitalId;
}

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    console.log('Seeding database...');

    const specs = [
      ['Cardiology', 'Heart and cardiovascular care', 'heart'],
      ['Dermatology', 'Skin and hair treatments', 'skin'],
      ['Orthopedics', 'Bone and joint care', 'bone'],
      ['Pediatrics', 'Child healthcare', 'baby'],
      ['General Physician', 'Primary care', 'stethoscope'],
      ['Neurology', 'Brain and nervous system', 'brain'],
    ];
    for (const [name, desc, icon] of specs) {
      await client.query(
        `INSERT INTO specializations (name, description, icon) VALUES ($1, $2, $3)
         ON CONFLICT (name) DO NOTHING`,
        [name, desc, icon]
      );
    }

    const passwordHash = await bcrypt.hash('Password@123', 12);

    const existingSuper = await client.query(
      "SELECT id FROM users WHERE email = 'super@platform.com' AND role = 'super_admin'"
    );
    if (existingSuper.rows.length === 0) {
      const superUser = await client.query(
        `INSERT INTO users (hospital_id, email, password_hash, role, email_verified)
         VALUES (NULL, 'super@platform.com', $1, 'super_admin', true) RETURNING id`,
        [passwordHash]
      );
      await client.query(
        `INSERT INTO admins (user_id, first_name, last_name, phone)
         VALUES ($1, 'Platform', 'Super Admin', '+91-9000000000')
         ON CONFLICT (user_id) DO NOTHING`,
        [superUser.rows[0].id]
      );
    }

    await seedHospital(
      client, passwordHash,
      { name: 'City Care Hospital', slug: 'city-care', address: '100 Main St, Mumbai', phone: '+91-9876543210', email: 'contact@city-care.com' },
      { email: 'admin@city-care.com', firstName: 'City', lastName: 'Admin', phone: '+91-9000000001' },
      [
        { email: 'dr.john@city-care.com', firstName: 'John', lastName: 'Smith', spec: 'Cardiology', fee: 800, phone: '+91-9000000011', bio: 'Dr. John Smith is a senior cardiologist with expertise in heart disease prevention, hypertension management, and post-operative cardiac care. He focuses on clear communication and personalized treatment plans for every patient.', receptionist: { email: 'reception1@city-care.com', firstName: 'Priya', lastName: 'Sharma', phone: '+91-9000000021' } },
        { email: 'dr.sarah@city-care.com', firstName: 'Sarah', lastName: 'Johnson', spec: 'Dermatology', fee: 600, phone: '+91-9000000012', bio: 'Dr. Sarah Johnson specializes in skin allergies, acne, eczema, and cosmetic dermatology. She helps patients understand their condition and choose safe, effective treatments.', receptionist: { email: 'reception2@city-care.com', firstName: 'Anita', lastName: 'Desai', phone: '+91-9000000022' } },
      ],
      [{ email: 'patient@city-care.com', firstName: 'Raj', lastName: 'Kumar', age: 32, gender: 'male', phone: '+91-9000000030', bloodGroup: 'B+', address: 'Mumbai' },
        { email: 'anita.mehta@city-care.com', firstName: 'Anita', lastName: 'Mehta', age: 28, gender: 'female', phone: '+91-9000000031', bloodGroup: 'A+', address: 'Mumbai' },
        { email: 'rohit.patel@city-care.com', firstName: 'Rohit', lastName: 'Patel', age: 40, gender: 'male', phone: '+91-9000000032', bloodGroup: 'O+', address: 'Mumbai' }]
    );

    await seedHospital(
      client, passwordHash,
      { name: 'Metro Health Center', slug: 'metro-health', address: '200 Metro Ave, Delhi', phone: '+91-9876543211', email: 'contact@metro-health.com' },
      { email: 'admin@metro-health.com', firstName: 'Metro', lastName: 'Admin', phone: '+91-9000000002' },
      [
        { email: 'dr.alex@metro-health.com', firstName: 'Alex', lastName: 'Chen', spec: 'General Physician', fee: 500, phone: '+91-9000000013', bio: 'Dr. Alex Chen provides comprehensive primary care including fever, infections, diabetes follow-ups, and general health check-ups for all age groups.', receptionist: { email: 'reception1@metro-health.com', firstName: 'Meera', lastName: 'Patel', phone: '+91-9000000023' } },
        { email: 'dr.emily@metro-health.com', firstName: 'Emily', lastName: 'Davis', spec: 'Pediatrics', fee: 700, phone: '+91-9000000014', bio: 'Dr. Emily Davis cares for infants, children, and adolescents with a gentle approach. She specializes in vaccinations, growth monitoring, and common childhood illnesses.', receptionist: { email: 'reception2@metro-health.com', firstName: 'Kavita', lastName: 'Rao', phone: '+91-9000000024' } },
      ],
      [{ email: 'patient@metro-health.com', firstName: 'Vikram', lastName: 'Singh', age: 45, gender: 'male', phone: '+91-9000000040', bloodGroup: 'O+', address: 'Delhi' }]
    );

    await client.query("UPDATE users SET role = 'hospital_admin' WHERE role = 'admin'");

    for (const [slug, title, content] of [
      ['city-care', 'Welcome to City Care Hospital', 'Book appointments online, track your live queue position, and download prescriptions from your dashboard. Need help? Visit reception or call us during working hours.'],
      ['metro-health', 'Welcome to Metro Health Center', 'Use the patient portal to find doctors, book slots, and view your bills. Stay updated with hospital announcements here.'],
    ]) {
      const h = await client.query('SELECT id FROM hospitals WHERE slug = $1', [slug]);
      if (!h.rows[0]) continue;
      const exists = await client.query(
        'SELECT id FROM announcements WHERE hospital_id = $1 AND title = $2 LIMIT 1',
        [h.rows[0].id, title]
      );
      if (exists.rows.length === 0) {
        await client.query(
          `INSERT INTO announcements (hospital_id, title, content, target_roles, is_active)
           VALUES ($1, $2, $3, ARRAY['patient','doctor','receptionist'], true)`,
          [h.rows[0].id, title, content]
        );
      }
    }

    await client.query('COMMIT');
    console.log('Seed completed. Demo credentials: Password@123');
    console.log('  Super Admin: super@platform.com (login at /platform/login)');
    console.log('  City Care Admin: admin@city-care.com');
    console.log('  Metro Health Admin: admin@metro-health.com');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seed failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
