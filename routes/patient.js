// routes/patient.js
// The page that opens when someone scans the QR code on a token slip.
//
// GET /p/:code shows a patient's live status: where they are in the camp
// (registered -> vitals -> doctor) and how many people are ahead of them.
// No login is needed, because the patient scans it with their own phone. The code is
// random and impossible to guess, and the page shows no phone number, address or diagnosis.
// If a staff member is logged in, the page also shows buttons for the next step.

const express = require('express');
const db = require('../db');

const router = express.Router();

// "Ramesh Kumar" -> "Ramesh K." (don't show full names on a public page)
function shortName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/);
  if (parts.length < 2) return parts[0] || 'Patient';
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

router.get('/p/:code', async (req, res) => {
  const code = req.params.code;
  const notFound = () => res.status(404).render('error', {
    title: 'Invalid QR code',
    message: 'This QR code is not a valid healO token slip.'
  });

  if (!/^[A-Za-z0-9_-]{6,32}$/.test(code)) return notFound();

  const reg = await db.get(`
    SELECT r.id, r.camp_id, r.token_no, r.status, r.public_code,
           p.name AS patient_name,
           c.name AS camp_name, c.location, c.camp_date, c.status AS camp_status,
           v.is_high_risk,
           co.follow_up_date
    FROM registrations r
    JOIN patients p ON p.id = r.patient_id
    JOIN camps c ON c.id = r.camp_id
    LEFT JOIN vitals v ON v.registration_id = r.id
    LEFT JOIN consultations co ON co.registration_id = r.id
    WHERE r.public_code = ?
  `, [code]);

  if (!reg) return notFound();

  // How many people are ahead in the line the patient is waiting in
  let ahead = 0;
  if (reg.status === 'registered') {
    // Vitals desk: first come, first served
    const row = await db.get(`
      SELECT COUNT(*) AS n FROM registrations
      WHERE camp_id = ? AND status = 'registered' AND id < ?
    `, [reg.camp_id, reg.id]);
    ahead = row.n;
  } else if (reg.status === 'vitals_done') {
    // Doctor: high-risk patients first, then first come, first served
    // (the same order as the doctor's queue page)
    const risk = reg.is_high_risk || 0;
    const row = await db.get(`
      SELECT COUNT(*) AS n FROM registrations r
      JOIN vitals v ON v.registration_id = r.id
      WHERE r.camp_id = ? AND r.status = 'vitals_done'
        AND (v.is_high_risk > ? OR (v.is_high_risk = ? AND r.id < ?))
    `, [reg.camp_id, risk, risk, reg.id]);
    ahead = row.n;
  }

  res.render('patient_status', {
    title: `Token ${reg.token_no}`,
    reg,
    displayName: shortName(reg.patient_name),
    ahead
  });
});

module.exports = router;
