// server.js
// The starting point of the app.
//   On your laptop:  node server.js
//   On Vercel:       Vercel imports this file and uses the exported app.

const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const path = require('path');

// Loading db.js connects to the database (and reads the .env file)
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;

if (isProduction && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET must be set in production.');
}

// Vercel sits in front of the app as a proxy. This lets secure cookies work behind it.
app.set('trust proxy', 1);

// ---------- Settings ----------
app.set('view engine', 'ejs');                       // use EJS for HTML pages
app.set('views', path.join(__dirname, 'views'));     // where the .ejs files live

// ---------- Middleware (runs on every request) ----------
app.use(express.urlencoded({ extended: false }));    // read HTML form data into req.body
app.use(express.static(path.join(__dirname, 'public'))); // serve CSS / JS files (Vercel serves public/ itself)

// Logins are stored in the database (table "user_sessions"), not in memory,
// so they survive restarts and work when Vercel runs several copies of the app.
app.use(session({
  store: new PgSession({
    pool: db.pool,
    tableName: 'user_sessions'                        // created by setup-db.js / seed.js
  }),
  secret: process.env.SESSION_SECRET || 'dev-only-secret-change-me', // signs the session cookie
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 8,                       // stay logged in for 8 hours
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction                              // HTTPS-only cookie on Vercel
  }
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
app.use(require('./routes/patient'));

// ---------- 404 page (no route matched) ----------
app.use((req, res) => {
  res.status(404).render('error', { title: 'Not Found', message: 'Sorry, that page does not exist.' });
});

// ---------- Error handler (something crashed inside a route) ----------
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', { title: 'Error', message: 'Something went wrong. Please try again.' });
});

// Start a normal server only when run with "node server.js".
// On Vercel the file is imported instead, and Vercel uses the exported app.
if (require.main === module) {
  // '0.0.0.0' lets phones on the same Wi-Fi open the app using the laptop's IP address
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`healO app running at http://localhost:${PORT}`);
  });
}

module.exports = app;
