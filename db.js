// db.js
// Opens the SQLite database file and creates all tables if they don't exist yet.
// Every other file does: const db = require('./db');

const Database = require('better-sqlite3');
const path = require('path');

// The database is a single file called camp.db inside the project folder
const db = new Database(path.join(__dirname, 'camp.db'));

// Make SQLite enforce FOREIGN KEY rules (it is off by default)
db.pragma('foreign_keys = ON');

// Create tables. "IF NOT EXISTS" means this is safe to run every time the app starts.
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('admin', 'volunteer', 'doctor'))
  );

  CREATE TABLE IF NOT EXISTS camps (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    location   TEXT NOT NULL,
    camp_date  TEXT NOT NULL,
    services   TEXT,
    status     TEXT NOT NULL DEFAULT 'active',   -- 'active' or 'closed'
    created_by INTEGER REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS patients (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    name    TEXT NOT NULL,
    age     INTEGER,
    gender  TEXT,                                -- 'male', 'female' or 'other'
    phone   TEXT,
    address TEXT
  );

  CREATE TABLE IF NOT EXISTS registrations (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    camp_id    INTEGER NOT NULL REFERENCES camps(id),
    patient_id INTEGER NOT NULL REFERENCES patients(id),
    token_no   TEXT NOT NULL,                    -- e.g. "T-001"
    qr_data    TEXT,                             -- QR image stored as a data URL
    status     TEXT NOT NULL DEFAULT 'registered', -- registered -> vitals_done -> consulted
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (camp_id, token_no)                   -- token numbers are unique inside one camp
  );

  CREATE TABLE IF NOT EXISTS vitals (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_id INTEGER NOT NULL REFERENCES registrations(id),
    bp_sys          INTEGER,
    bp_dia          INTEGER,
    sugar           INTEGER,
    weight          REAL,
    height          REAL,
    temperature     REAL,
    is_high_risk    INTEGER DEFAULT 0,           -- SQLite has no true boolean: 1 = yes, 0 = no
    recorded_by     INTEGER REFERENCES users(id),
    created_at      TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS consultations (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_id INTEGER NOT NULL REFERENCES registrations(id),
    doctor_id       INTEGER REFERENCES users(id),
    diagnosis       TEXT NOT NULL,
    prescription    TEXT,
    follow_up_date  TEXT,
    created_at      TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

module.exports = db;
