// routes/registrations.js
// Registering a new patient at a camp and showing their printable token slip.

const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { setFlash, getActiveCamp, registerPatient, patientLink, qrImage } = require('../helpers');

const router = express.Router();

// Helper: get one registration together with its patient and camp details
async function getSlip(registrationId) {
  const regId = Number(registrationId);
  if (!Number.isInteger(regId)) return undefined;
  return db.get(`
    SELECT r.*, p.name AS patient_name, p.age, p.gender, p.phone,
           c.name AS camp_name, c.location, c.camp_date
    FROM registrations r
    JOIN patients p ON p.id = r.patient_id
    JOIN camps c ON c.id = r.camp_id
    WHERE r.id = ?
  `, [regId]);
}

// Helper: show the registration form (used on first load and after an error)
async function showForm(res, form) {
  const camps = await db.all("SELECT * FROM camps WHERE status = 'active' ORDER BY id DESC");
  const activeCamp = await getActiveCamp();
  res.render('register', { title: 'Register Patient', camps, activeCamp, form });
}

// GET /register - patient registration form (pick the active camp + patient details)
router.get('/register', requireRole('volunteer', 'admin'), async (req, res) => {
  await showForm(res, {});
});

// POST /register - save patient, create token + QR, then show the printable slip
router.post('/register', requireRole('volunteer', 'admin'), async (req, res) => {
  const campId = Number(req.body.camp_id);
  const name = (req.body.name || '').trim();
  const age = req.body.age ? Number(req.body.age) : null;
  const gender = req.body.gender || '';
  const phone = (req.body.phone || '').trim();
  const address = (req.body.address || '').trim();

  // Check the camp exists and is still open
  const camp = Number.isInteger(campId)
    ? await db.get("SELECT * FROM camps WHERE id = ? AND status = 'active'", [campId])
    : null;

  // Simple form checks
  let error = null;
  if (!camp) error = 'Please choose an active camp.';
  else if (!name) error = 'Patient name is required.';
  else if (age === null || Number.isNaN(age) || age < 0 || age > 120) error = 'Please enter a valid age (0-120).';
  else if (!['male', 'female', 'other'].includes(gender)) error = 'Please choose a gender.';

  if (error) {
    res.locals.flash = { type: 'error', message: error };
    return await showForm(res, req.body);
  }

  const registrationId = await registerPatient(campId, { name, age, gender, phone, address });

  setFlash(req, 'success', 'Patient registered. Print or show this slip to the patient.');
  res.redirect(`/registrations/${registrationId}/qr`);
});

// GET /registrations/:id/qr - printable slip with name, token number and QR image
router.get('/registrations/:id/qr', requireRole('volunteer', 'admin'), async (req, res) => {
  const slip = await getSlip(req.params.id);
  if (!slip) {
    setFlash(req, 'error', 'Registration not found.');
    return res.redirect('/queue');
  }

  // The QR code is a real link to the patient's live status page
  const qrLink = patientLink(req, slip.public_code);
  const qrSrc = await qrImage(qrLink);

  // A QR that points to "localhost" only works on this laptop, not on a phone
  const isLocalOnly = /^https?:\/\/(localhost|127\.0\.0\.1)/.test(qrLink);

  res.render('slip', { title: `Token ${slip.token_no}`, slip, qrLink, qrSrc, isLocalOnly });
});

module.exports = router;
