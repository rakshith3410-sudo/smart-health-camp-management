// routes/doctor.js
// The doctor's queue and the consultation (diagnosis + prescription) page.

const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { setFlash, getActiveCamp } = require('../helpers');

const router = express.Router();

// Helper: get a registration with its patient details
async function getRegistration(id) {
  const regId = Number(id);
  if (!Number.isInteger(regId)) return undefined; // e.g. /consult/abc
  return db.get(`
    SELECT r.*, p.name AS patient_name, p.age, p.gender, p.phone, p.address
    FROM registrations r
    JOIN patients p ON p.id = r.patient_id
    WHERE r.id = ?
  `, [regId]);
}

// GET /doctor/queue - patients in the active camp whose vitals are done (high-risk first)
router.get('/doctor/queue', requireRole('doctor'), async (req, res) => {
  const camp = await getActiveCamp();
  let rows = [];

  if (camp) {
    rows = await db.all(`
      SELECT r.id, r.token_no, p.name AS patient_name, p.age, p.gender,
             v.bp_sys, v.bp_dia, v.sugar, v.is_high_risk
      FROM registrations r
      JOIN patients p ON p.id = r.patient_id
      JOIN vitals v ON v.registration_id = r.id
      WHERE r.camp_id = ? AND r.status = 'vitals_done'
      ORDER BY v.is_high_risk DESC, r.id ASC
    `, [camp.id]);
  }

  res.render('doctor_queue', { title: 'Doctor Queue', camp, rows });
});

// GET /consult/:registrationId - patient details, vitals, and the consultation form
router.get('/consult/:registrationId', requireRole('doctor'), async (req, res) => {
  const reg = await getRegistration(req.params.registrationId);
  if (!reg) {
    setFlash(req, 'error', 'Patient not found.');
    return res.redirect('/doctor/queue');
  }

  const vitals = await db.get('SELECT * FROM vitals WHERE registration_id = ?', [reg.id]);

  // If the patient was already seen, load that consultation to show it
  const consultation = await db.get(`
    SELECT c.*, u.name AS doctor_name
    FROM consultations c
    LEFT JOIN users u ON u.id = c.doctor_id
    WHERE c.registration_id = ?
  `, [reg.id]);

  res.render('consult', { title: 'Consultation', reg, vitals, consultation, form: {} });
});

// POST /consult/:registrationId - save diagnosis + prescription, mark status 'consulted'
router.post('/consult/:registrationId', requireRole('doctor'), async (req, res) => {
  const reg = await getRegistration(req.params.registrationId);
  if (!reg) {
    setFlash(req, 'error', 'Patient not found.');
    return res.redirect('/doctor/queue');
  }

  if (reg.status === 'registered') {
    setFlash(req, 'error', 'Vitals must be recorded before the consultation.');
    return res.redirect('/doctor/queue');
  }
  if (reg.status === 'consulted') {
    setFlash(req, 'error', 'This patient has already been consulted.');
    return res.redirect(`/consult/${reg.id}`);
  }

  const diagnosis = (req.body.diagnosis || '').trim();
  const prescription = (req.body.prescription || '').trim();
  const followUpDate = (req.body.follow_up_date || '').trim() || null; // optional

  if (!diagnosis) {
    const vitals = await db.get('SELECT * FROM vitals WHERE registration_id = ?', [reg.id]);
    res.locals.flash = { type: 'error', message: 'Diagnosis is required.' };
    return res.render('consult', { title: 'Consultation', reg, vitals, consultation: null, form: req.body });
  }

  // Save consultation and update status together
  await db.transaction(async (tx) => {
    await tx.run(`
      INSERT INTO consultations (registration_id, doctor_id, diagnosis, prescription, follow_up_date)
      VALUES (?, ?, ?, ?, ?)
    `, [reg.id, req.session.user.id, diagnosis, prescription, followUpDate]);

    await tx.run("UPDATE registrations SET status = 'consulted' WHERE id = ?", [reg.id]);
  });

  setFlash(req, 'success', `Consultation saved for ${reg.patient_name} (${reg.token_no}).`);
  res.redirect('/doctor/queue');
});

module.exports = router;
