// server.js
// The starting point of the app. Run it with:  node server.js

const express = require('express');
const session = require('express-session');
const path = require('path');

// Loading db.js creates the tables if they are missing
require('./db');

const app = express();
const PORT = 3000;

// ---------- Settings ----------
app.set('view engine', 'ejs');                       // use EJS for HTML pages
app.set('views', path.join(__dirname, 'views'));     // where the .ejs files live

// ---------- Middleware (runs on every request) ----------
app.use(express.urlencoded({ extended: false }));    // read HTML form data into req.body
app.use(express.static(path.join(__dirname, 'public'))); // serve CSS / JS files

app.use(session({
  secret: 'health-camp-secret-change-me',            // used to sign the session cookie
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 8 }              // stay logged in for 8 hours
}));

// Make the logged-in user and any flash message available in every EJS page
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;                          // flash messages show only once
  res.locals.title = 'healO';
  next();
});

// ---------- Routes ----------
app.use(require('./routes/auth'));
app.use(require('./routes/dashboard'));
app.use(require('./routes/camps'));
app.use(require('./routes/registrations'));
app.use(require('./routes/checkin'));
app.use(require('./routes/vitals'));
app.use(require('./routes/doctor'));
app.use(require('./routes/reports'));

// ---------- 404 page (no route matched) ----------
app.use((req, res) => {
  res.status(404).render('error', { title: 'Not Found', message: 'Sorry, that page does not exist.' });
});

// ---------- Error handler (something crashed inside a route) ----------
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', { title: 'Error', message: 'Something went wrong. Please try again.' });
});

// '0.0.0.0' lets phones on the same Wi-Fi open the app using the laptop's IP address
app.listen(PORT, '0.0.0.0', () => {
  console.log(`healO app running at http://localhost:${PORT}`);
});
