// helpers.js
// Small shared functions used by several route files (and by seed.js).

const QRCode = require('qrcode');
const db = require('./db');

// Returns the most recent camp with status 'active', or undefined if there is none.
function getActiveCamp() {
  return db.prepare("SELECT * FROM camps WHERE status = 'active' ORDER BY id DESC LIMIT 1").get();
}

// Saves a one-time message in the session. It is shown on the next page, then removed.
// type is 'success' or 'error'.
function setFlash(req, type, message) {
  req.session.flash = { type, message };
}

// Works out the next token for a camp: "T-001", "T-002", ...
// Tokens are sequential PER CAMP, so every new camp starts again at T-001.
function nextTokenNo(campId) {
  const row = db.prepare('SELECT COUNT(*) AS n FROM registrations WHERE camp_id = ?').get(campId);
  const nextNumber = row.n + 1;
  return 'T-' + String(nextNumber).padStart(3, '0'); // 7 -> "T-007"
}

// Creates a patient + a registration (with token and QR code) for a camp.
// Returns the new registration id.
// It is "async" because making the QR image takes a moment.
async function registerPatient(campId, patient) {
  // 1. Save the patient
  const patientResult = db.prepare(
    'INSERT INTO patients (name, age, gender, phone, address) VALUES (?, ?, ?, ?, ?)'
  ).run(patient.name, patient.age, patient.gender, patient.phone, patient.address);
  const patientId = patientResult.lastInsertRowid;

  // 2. Make the token number and a QR code image whose content is that token
  const tokenNo = nextTokenNo(campId);
  const qrDataUrl = await QRCode.toDataURL(tokenNo, { width: 250, margin: 2 });

  // 3. Save the registration
  const regResult = db.prepare(
    'INSERT INTO registrations (camp_id, patient_id, token_no, qr_data) VALUES (?, ?, ?, ?)'
  ).run(campId, patientId, tokenNo, qrDataUrl);

  return regResult.lastInsertRowid;
}

// Returns true if the vitals are in the high-risk range.
// Rule: BP systolic >= 140 OR BP diastolic >= 90 OR blood sugar >= 200
function isHighRisk(bpSys, bpDia, sugar) {
  return bpSys >= 140 || bpDia >= 90 || sugar >= 200;
}

module.exports = { getActiveCamp, setFlash, nextTokenNo, registerPatient, isHighRisk };
