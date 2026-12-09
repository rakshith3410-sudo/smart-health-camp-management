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

  if (!tokenNo && !/\/p\//.test(typed)) {
    res.locals.flash = { type: 'error', message: 'Please scan a QR code or type a token number.' };
    return res.render('checkin', { title: 'Check-in', camp, result: null, typed });
  }

  // A scanned slip QR is a link like https://.../p/x7Kq2mP9aB4c: look it up by that code.
  // Anything else is treated as a typed token number.
  const linkMatch = typed.match(/\/p\/([A-Za-z0-9_-]{6,32})/);
  const result = await db.get(`
    SELECT r.*, p.name AS patient_name, p.age, p.gender, p.phone
    FROM registrations r
    JOIN patients p ON p.id = r.patient_id
    WHERE r.camp_id = ? AND ${linkMatch ? 'r.public_code = ?' : 'r.token_no = ?'}
  `, [camp.id, linkMatch ? linkMatch[1] : tokenNo]);

  if (!result) {
    const what = linkMatch ? 'This QR code' : `Token "${typed}"`;
    res.locals.flash = { type: 'error', message: `${what} was not found in this camp.` };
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
