// routes/vitals.js
// Volunteers record a patient's vitals (BP, sugar, weight, height, temperature).

const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { setFlash, isHighRisk } = require('../helpers');

const router = express.Router();

// Helper: get the registration + patient for the given id
async function getRegistration(id) {
  const regId = Number(id);
  if (!Number.isInteger(regId)) return undefined; // e.g. /vitals/abc
  return db.get(`
    SELECT r.*, p.name AS patient_name, p.age, p.gender
    FROM registrations r
    JOIN patients p ON p.id = r.patient_id
    WHERE r.id = ?
  `, [regId]);
}

// Helper: read a number from the form. Returns null if the box was left empty.
function toNumber(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  return Number(value);
}

// GET /vitals/:registrationId - show the vitals form, or the saved result if already done
router.get('/vitals/:registrationId', requireRole('volunteer', 'admin'), async (req, res) => {
  const reg = await getRegistration(req.params.registrationId);
  if (!reg) {
    setFlash(req, 'error', 'Registration not found.');
    return res.redirect('/queue');
  }

  // If vitals were already saved, show them instead of an empty form
  const vitals = await db.get('SELECT * FROM vitals WHERE registration_id = ?', [reg.id]);

  res.render('vitals', { title: 'Vitals', reg, vitals, form: {} });
});

// POST /vitals/:registrationId - save vitals, work out high risk, mark status 'vitals_done'
router.post('/vitals/:registrationId', requireRole('volunteer', 'admin'), async (req, res) => {
  const reg = await getRegistration(req.params.registrationId);
  if (!reg) {
    setFlash(req, 'error', 'Registration not found.');
    return res.redirect('/queue');
  }

  // Do not allow vitals to be entered twice
  if (reg.status !== 'registered') {
    setFlash(req, 'error', 'Vitals for this patient were already recorded.');
    return res.redirect(`/vitals/${reg.id}`);
  }

  const bpSys = toNumber(req.body.bp_sys);
  const bpDia = toNumber(req.body.bp_dia);
  const sugar = toNumber(req.body.sugar);
  const weight = toNumber(req.body.weight);
  const height = toNumber(req.body.height);
  const temperature = toNumber(req.body.temperature);

  // BP and sugar are required because the high-risk check needs them
  let error = null;
  if (bpSys === null || bpDia === null || sugar === null) {
    error = 'BP (systolic and diastolic) and blood sugar are required.';
  } else if ([bpSys, bpDia, sugar, weight, height, temperature].some(n => n !== null && (Number.isNaN(n) || n < 0))) {
    error = 'Please enter only positive numbers.';
  } else if (bpSys < 50 || bpSys > 300 || bpDia < 30 || bpDia > 200) {
    error = 'BP values look wrong. Please check them again.';
  } else if (sugar < 20 || sugar > 800) {
    error = 'Sugar value looks wrong. Please check it again.';
  }

  if (error) {
    res.locals.flash = { type: 'error', message: error };
    return res.render('vitals', { title: 'Vitals', reg, vitals: null, form: req.body });
  }

  const highRisk = isHighRisk(bpSys, bpDia, sugar);

  // A transaction makes sure BOTH queries succeed, or neither does
  await db.transaction(async (tx) => {
    await tx.run(`
      INSERT INTO vitals (registration_id, bp_sys, bp_dia, sugar, weight, height, temperature, is_high_risk, recorded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [reg.id, bpSys, bpDia, sugar, weight, height, temperature, highRisk ? 1 : 0, req.session.user.id]);

    await tx.run("UPDATE registrations SET status = 'vitals_done' WHERE id = ?", [reg.id]);
  });

  if (highRisk) {
    setFlash(req, 'error', `⚠️ ${reg.patient_name} is HIGH RISK. Please inform the doctor.`);
  } else {
    setFlash(req, 'success', `Vitals saved for ${reg.patient_name}. Patient sent to the doctor queue.`);
  }
  res.redirect(`/vitals/${reg.id}`);
});

module.exports = router;
