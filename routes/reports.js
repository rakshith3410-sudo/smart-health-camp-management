// routes/reports.js
// Admin report: totals, high-risk count, gender split and a chart.

const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { getActiveCamp } = require('../helpers');

const router = express.Router();

// GET /reports - summary for one camp (default: the active camp) or for all camps
router.get('/reports', requireRole('admin'), (req, res) => {
  const camps = db.prepare('SELECT id, name, camp_date FROM camps ORDER BY id DESC').all();

  // Which camp to report on: from the dropdown (?camp_id=...), else the active camp, else all
  let campId = req.query.camp_id;
  if (campId === undefined) {
    const active = getActiveCamp();
    campId = active ? String(active.id) : 'all';
  }

  // Build a WHERE part so the same queries work for "one camp" and "all camps"
  const where = campId === 'all' ? '1 = 1' : 'r.camp_id = ?';
  const params = campId === 'all' ? [] : [Number(campId)];

  // Count registrations by status
  const totals = { total: 0, registered: 0, vitals_done: 0, consulted: 0 };
  db.prepare(`SELECT r.status, COUNT(*) AS n FROM registrations r WHERE ${where} GROUP BY r.status`)
    .all(...params)
    .forEach(row => {
      totals[row.status] = row.n;
      totals.total += row.n;
    });

  // "Vitals done" in the report means everyone whose vitals were taken
  // (patients who were consulted also had their vitals done earlier)
  const vitalsTaken = totals.vitals_done + totals.consulted;

  // Count high-risk patients
  const highRisk = db.prepare(`
    SELECT COUNT(*) AS n FROM vitals v
    JOIN registrations r ON r.id = v.registration_id
    WHERE ${where} AND v.is_high_risk = 1
  `).get(...params).n;

  // Count patients by gender
  const gender = { male: 0, female: 0, other: 0 };
  db.prepare(`
    SELECT p.gender, COUNT(*) AS n FROM registrations r
    JOIN patients p ON p.id = r.patient_id
    WHERE ${where}
    GROUP BY p.gender
  `).all(...params).forEach(row => {
    if (gender[row.gender] !== undefined) gender[row.gender] = row.n;
  });

  // Numbers for the Chart.js bar chart: where each patient currently is in the camp flow
  const chart = {
    labels: ['Waiting for vitals', 'Waiting for doctor', 'Consulted'],
    values: [totals.registered, totals.vitals_done, totals.consulted]
  };

  res.render('reports', {
    title: 'Reports', camps, campId, totals, vitalsTaken, highRisk, gender, chart
  });
});

module.exports = router;
