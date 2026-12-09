// seed.js
// Fills the database with demo users, one camp, and some patients.
// Run it once with:  node seed.js
// WARNING: it deletes all existing data first, so you always get a fresh demo.

const bcrypt = require('bcrypt');
const db = require('./db');
const { registerPatient, isHighRisk } = require('./helpers');

async function seed() {
  // 1. Empty all tables (children first, because of the foreign keys)
  db.exec(`
    DELETE FROM consultations;
    DELETE FROM vitals;
    DELETE FROM registrations;
    DELETE FROM patients;
    DELETE FROM camps;
    DELETE FROM users;
    DELETE FROM sqlite_sequence;  -- resets the auto-increment ids back to 1
  `);

  // 2. Users (passwords are hashed with bcrypt before saving)
  const users = [
    { name: 'Camp Admin',      email: 'admin@camp.com',     password: 'admin123', role: 'admin' },
    { name: 'Riya (Volunteer)', email: 'volunteer@camp.com', password: 'vol123',   role: 'volunteer' },
    { name: 'Dr. Mehta',       email: 'doctor@camp.com',    password: 'doc123',   role: 'doctor' }
  ];

  const insertUser = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
  const userIds = {};
  for (const u of users) {
    const hash = bcrypt.hashSync(u.password, 10);   // 10 = how hard the hash is to crack
    userIds[u.role] = insertUser.run(u.name, u.email, hash, u.role).lastInsertRowid;
  }

  // 3. One active camp (dated today)
  const today = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
  const campId = db.prepare(
    'INSERT INTO camps (name, location, camp_date, services, created_by) VALUES (?, ?, ?, ?, ?)'
  ).run(
    'Community Health Camp - Demo',
    'Community Hall, Main Road',
    today,
    'BP check, Blood sugar test, BMI, General consultation',
    userIds.admin
  ).lastInsertRowid;

  // 4. Sample patients (each gets a token + QR code)
  const patients = [
    { name: 'Ramesh Kumar', age: 58, gender: 'male',   phone: '9876500001', address: 'Ward 3' },
    { name: 'Sunita Devi',  age: 45, gender: 'female', phone: '9876500002', address: 'Ward 5' },
    { name: 'Arjun Singh',  age: 32, gender: 'male',   phone: '9876500003', address: 'Ward 1' },
    { name: 'Fatima Shaikh', age: 63, gender: 'female', phone: '9876500004', address: 'Ward 2' },
    { name: 'Alex Joseph',  age: 27, gender: 'other',  phone: '9876500005', address: 'Ward 4' }
  ];

  const regIds = [];
  for (const p of patients) {
    regIds.push(await registerPatient(campId, p));
  }

  // 5. Vitals for the first three patients (Ramesh is high-risk)
  const sampleVitals = [
    { regId: regIds[0], bp_sys: 160, bp_dia: 100, sugar: 240, weight: 82, height: 168, temperature: 98.4 },
    { regId: regIds[1], bp_sys: 118, bp_dia: 78,  sugar: 105, weight: 60, height: 155, temperature: 98.6 },
    { regId: regIds[2], bp_sys: 124, bp_dia: 82,  sugar: 96,  weight: 70, height: 175, temperature: 99.1 }
  ];

  const insertVitals = db.prepare(`
    INSERT INTO vitals (registration_id, bp_sys, bp_dia, sugar, weight, height, temperature, is_high_risk, recorded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const v of sampleVitals) {
    const risk = isHighRisk(v.bp_sys, v.bp_dia, v.sugar) ? 1 : 0;
    insertVitals.run(v.regId, v.bp_sys, v.bp_dia, v.sugar, v.weight, v.height, v.temperature, risk, userIds.volunteer);
    db.prepare("UPDATE registrations SET status = 'vitals_done' WHERE id = ?").run(v.regId);
  }

  // 6. One consultation already done (Arjun), so every status appears in the reports
  db.prepare(`
    INSERT INTO consultations (registration_id, doctor_id, diagnosis, prescription, follow_up_date)
    VALUES (?, ?, ?, ?, ?)
  `).run(regIds[2], userIds.doctor, 'Mild viral fever', 'Tab. Paracetamol 500mg - twice daily for 3 days\nPlenty of fluids', null);
  db.prepare("UPDATE registrations SET status = 'consulted' WHERE id = ?").run(regIds[2]);

  // 7. Print the login details
  console.log('Database seeded!');
  console.log('');
  console.log('Login with:');
  console.log('  admin@camp.com      / admin123   (admin)');
  console.log('  volunteer@camp.com  / vol123     (volunteer)');
  console.log('  doctor@camp.com     / doc123     (doctor)');
  console.log('');
  console.log('Sample tokens: T-001 (high risk), T-002, T-003 (consulted), T-004, T-005 (waiting for vitals)');
}

seed().catch(err => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
