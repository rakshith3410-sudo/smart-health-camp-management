// helpers.js
// Small shared functions used by several route files (and by seed.js).

const crypto = require('crypto');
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

// A random code such as "x7Kq2mP9aB4c" (12 letters/digits/-/_).
// It goes into the patient's QR link, so it must be impossible to guess.
function newPublicCode() {
  return crypto.randomBytes(9).toString('base64url');
}

// The web address of this site, e.g. "https://healo.vercel.app".
// Set PUBLIC_URL to force one; otherwise it is the address the browser used.
function siteUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/+$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

// The link stored inside a patient's QR code
function patientLink(req, publicCode) {
  return `${siteUrl(req)}/p/${publicCode}`;
}

// Makes a QR code image (as a data URL that can go straight into <img src>)
function qrImage(text) {
  return QRCode.toDataURL(text, { width: 300, margin: 2, errorCorrectionLevel: 'M' });
}

// Creates a patient + a registration (with token and a public code) for a camp.
// Returns the new registration id.
// The QR image itself is made when the slip is shown, because it contains the
// site's address (which is different on a laptop and on Vercel).
async function registerPatient(campId, patient) {
  // 1. Save the patient
  const newPatient = await db.get(
    'INSERT INTO patients (name, age, gender, phone, address) VALUES (?, ?, ?, ?, ?) RETURNING id',
    [patient.name, patient.age, patient.gender, patient.phone, patient.address]
  );
  const patientId = newPatient.id;

  // 2. Make the token number and the secret code used in the QR link
  const tokenNo = await nextTokenNo(campId);
  const publicCode = newPublicCode();

  // 3. Save the registration
  const newReg = await db.get(
    'INSERT INTO registrations (camp_id, patient_id, token_no, public_code) VALUES (?, ?, ?, ?) RETURNING id',
    [campId, patientId, tokenNo, publicCode]
  );

  return newReg.id;
}

// Returns true if the vitals are in the high-risk range.
// Rule: BP systolic >= 140 OR BP diastolic >= 90 OR blood sugar >= 200
function isHighRisk(bpSys, bpDia, sugar) {
  return bpSys >= 140 || bpDia >= 90 || sugar >= 200;
}

module.exports = {
  getActiveCamp, setFlash, nextTokenNo, registerPatient, isHighRisk,
  siteUrl, patientLink, qrImage
};
