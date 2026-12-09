// routes/checkin.js
// Check-in (scan QR or type token) and the live queue for the active camp.

const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { getActiveCamp } = require('../helpers');

const router = express.Router();

// Turns what the user typed into a proper token.
// "t-5", "T-005", "5" and " T-005 " all become "T-005".
function normaliseToken(text) {
  const digits = String(text || '').toUpperCase().replace(/[^0-9]/g, '');
  if (!digits) return '';
  return 'T-' + String(Number(digits)).padStart(3, '0');
}

// GET /checkin - page with a QR scanner and a manual token box
router.get('/checkin', requireRole('volunteer', 'admin'), async (req, res) => {
  res.render('checkin', { title: 'Check-in', camp: await getActiveCamp(), result: null, typed: '' });
});

// POST /checkin - find the registration for the token in the active camp
router.post('/checkin', requireRole('volunteer', 'admin'), async (req, res) => {
  const camp = await getActiveCamp();
  const typed = (req.body.token || '').trim();
  const tokenNo = normaliseToken(typed);

  if (!camp) {
    res.locals.flash = { type: 'error', message: 'There is no active camp.' };
    return res.render('checkin', { title: 'Check-in', camp, result: null, typed });
  }

  if (!tokenNo) {
    res.locals.flash = { type: 'error', message: 'Please scan a QR code or type a token number.' };
    return res.render('checkin', { title: 'Check-in', camp, result: null, typed });
  }

  const result = await db.get(`
    SELECT r.*, p.name AS patient_name, p.age, p.gender, p.phone
    FROM registrations r
    JOIN patients p ON p.id = r.patient_id
    WHERE r.camp_id = ? AND r.token_no = ?
  `, [camp.id, tokenNo]);

  if (!result) {
    res.locals.flash = { type: 'error', message: `Token "${typed}" was not found in this camp.` };
    return res.render('checkin', { title: 'Check-in', camp, result: null, typed });
  }

  res.render('checkin', { title: 'Check-in', camp, result, typed: '' });
});

// GET /queue - table of every registration in the active camp
router.get('/queue', requireRole('volunteer', 'admin'), async (req, res) => {
  const camp = await getActiveCamp();
  let rows = [];

  if (camp) {
    rows = await db.all(`
      SELECT r.id, r.token_no, r.status, p.name AS patient_name, p.age, p.gender,
             v.is_high_risk
      FROM registrations r
      JOIN patients p ON p.id = r.patient_id
      LEFT JOIN vitals v ON v.registration_id = r.id
      WHERE r.camp_id = ?
      ORDER BY r.id
    `, [camp.id]);
  }

  res.render('queue', { title: 'Queue', camp, rows });
});

module.exports = router;
