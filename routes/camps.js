// routes/camps.js
// Admin pages to list, create, and open/close camps.

const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { setFlash } = require('../helpers');

const router = express.Router();

// GET /camps - list all camps with how many patients registered in each
router.get('/camps', requireRole('admin'), async (req, res) => {
  const camps = await db.all(`
    SELECT c.*, COUNT(r.id) AS patient_count
    FROM camps c
    LEFT JOIN registrations r ON r.camp_id = c.id
    GROUP BY c.id
    ORDER BY c.id DESC
  `);

  res.render('camps', { title: 'Camps', camps });
});

// GET /camps/new - show the "create camp" form
router.get('/camps/new', requireRole('admin'), (req, res) => {
  res.render('camp_new', { title: 'New Camp', form: {} });
});

// POST /camps - save a new camp (it starts as 'active')
router.post('/camps', requireRole('admin'), async (req, res) => {
  const name = (req.body.name || '').trim();
  const location = (req.body.location || '').trim();
  const campDate = (req.body.camp_date || '').trim();
  const services = (req.body.services || '').trim();

  // Basic check: the first three fields are required
  if (!name || !location || !campDate) {
    res.locals.flash = { type: 'error', message: 'Name, location and date are required.' };
    return res.render('camp_new', { title: 'New Camp', form: req.body });
  }

  await db.run(
    'INSERT INTO camps (name, location, camp_date, services, created_by) VALUES (?, ?, ?, ?, ?)',
    [name, location, campDate, services, req.session.user.id]
  );

  setFlash(req, 'success', `Camp "${name}" created.`);
  res.redirect('/camps');
});

// POST /camps/:id/toggle - switch a camp between 'active' and 'closed'
router.post('/camps/:id/toggle', requireRole('admin'), async (req, res) => {
  const campId = Number(req.params.id);
  const camp = Number.isInteger(campId) ? await db.get('SELECT * FROM camps WHERE id = ?', [campId]) : null;
  if (!camp) {
    setFlash(req, 'error', 'Camp not found.');
    return res.redirect('/camps');
  }

  const newStatus = camp.status === 'active' ? 'closed' : 'active';
  await db.run('UPDATE camps SET status = ? WHERE id = ?', [newStatus, camp.id]);

  setFlash(req, 'success', `Camp "${camp.name}" is now ${newStatus}.`);
  res.redirect('/camps');
});

module.exports = router;
