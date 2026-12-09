// routes/dashboard.js
// The home page. It shows different quick links depending on the user's role.

const express = require('express');
const db = require('../db');
const { requireLogin } = require('../middleware/auth');
const { getActiveCamp } = require('../helpers');

const router = express.Router();

// GET / - dashboard with counts for the active camp
router.get('/', requireLogin, async (req, res) => {
  const camp = await getActiveCamp();

  // Default counts are zero (used when there is no active camp)
  let counts = { total: 0, registered: 0, vitals_done: 0, consulted: 0, high_risk: 0 };

  if (camp) {
    // Count registrations in each status for this camp
    const rows = await db.all(
      'SELECT status, COUNT(*) AS n FROM registrations WHERE camp_id = ? GROUP BY status',
      [camp.id]
    );

    rows.forEach(row => {
      counts[row.status] = row.n;
      counts.total += row.n;
    });

    // Count high-risk patients in this camp
    const highRiskRow = await db.get(`
      SELECT COUNT(*) AS n FROM vitals v
      JOIN registrations r ON r.id = v.registration_id
      WHERE r.camp_id = ? AND v.is_high_risk = 1
    `, [camp.id]);
    counts.high_risk = highRiskRow.n;
  }

  res.render('dashboard', { title: 'Dashboard', camp, counts });
});

module.exports = router;
