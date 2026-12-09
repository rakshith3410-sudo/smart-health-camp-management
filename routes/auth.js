// routes/auth.js
// Login and logout.

const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { setFlash } = require('../helpers');

const router = express.Router();

// GET /login - show the login form (or go to dashboard if already logged in)
router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/');
  res.render('login', { title: 'Login' });
});

// POST /login - check email + password, then save the user in the session
router.post('/login', async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password || '';

  if (!email || !password) {
    setFlash(req, 'error', 'Please enter both email and password.');
    return res.redirect('/login');
  }

  const user = await db.get('SELECT * FROM users WHERE email = ?', [email]);

  // bcrypt.compare checks the typed password against the saved hash
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    setFlash(req, 'error', 'Wrong email or password.');
    return res.redirect('/login');
  }

  // Only store safe fields in the session (never the password hash)
  req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role };
  setFlash(req, 'success', `Welcome, ${user.name}!`);
  res.redirect('/');
});

// GET /logout - forget the session and go back to login
router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

module.exports = router;
