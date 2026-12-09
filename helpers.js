// helpers.js
// Small shared functions used by several route files (and by seed.js).

const QRCode = require('qrcode');
const db = require('./db');

// Returns the most recent camp with status 'active', or undefined if there is none.
async function getActiveCamp() {
  return db.get("SELECT * FROM camps WHERE status = 'active' ORDER BY id DESC LIMIT 1");
}

// Saves a one-time message in the session. It is shown on the next page, then removed.
// type is 'success' or 'error'.
function setFlash(req, type, message) {
  req.session.flash = { type, message };
}

// Works out the next token for a camp: "T-001", "T-002", ...
// Tokens are sequential PER CAMP, so every new camp starts again at T-001.
async function nextTokenNo(campId) {
  const row = await db.get('SELECT COUNT(*) AS n FROM registrations WHERE camp_id = ?', [campId]);
  const nextNumber = row.n + 1;
  return 'T-' + String(nextNumber).padStart(3, '0'); // 7 -> "T-007"
}

// Creates a patient + a registration (with token and QR code) for a camp.
// Returns the new registration id.
// It is "async" because the database and the QR image both take a moment.
async function registerPatient(campId, patient) {
  // 1. Save the patient
  const newPatient = await db.get(
    'INSERT INTO patients (name, age, gender, phone, address) VALUES (?, ?, ?, ?, ?) RETURNING id',
    [patient.name, patient.age, patient.gender, patient.phone, patient.address]
  );
  const patientId = newPatient.id;

  // 2. Make the token number and a QR code image whose content is that token
  const tokenNo = await nextTokenNo(campId);
  const qrDataUrl = await QRCode.toDataURL(tokenNo, { width: 250, margin: 2 });

  // 3. Save the registration
  const newReg = await db.get(
    'INSERT INTO registrations (camp_id, patient_id, token_no, qr_data) VALUES (?, ?, ?, ?) RETURNING id',
    [campId, patientId, tokenNo, qrDataUrl]
  );

  return newReg.id;
}

// Returns true if the vitals are in the high-risk range.
// Rule: BP systolic >= 140 OR BP diastolic >= 90 OR blood sugar >= 200
function isHighRisk(bpSys, bpDia, sugar) {
  return bpSys >= 140 || bpDia >= 90 || sugar >= 200;
}

module.exports = { getActiveCamp, setFlash, nextTokenNo, registerPatient, isHighRisk };
