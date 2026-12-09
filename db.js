// db.js
// Connects to the PostgreSQL database (hosted on Supabase) and gives the rest of
// the app a few small helper functions. Every other file does:
//   const db = require('./db');
//   const user = await db.get('SELECT * FROM users WHERE email = ?', [email]);
//
// The connection string comes from the DATABASE_URL environment variable.
// Locally it is read from the .env file; on Vercel it is set in the project settings.

require('dotenv').config({ quiet: true });
const { Pool, types } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
}

// COUNT(*) returns a "bigint", which the pg library gives back as a string ("5").
// Turn it into a normal JavaScript number instead.
types.setTypeParser(20, value => parseInt(value, 10));

const isLocalDb = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Supabase requires SSL. A local Postgres usually does not.
  ssl: isLocalDb ? false : { rejectUnauthorized: false },
  // Vercel runs many small copies of the app, so keep each one's pool small
  max: 3
});

// The SQL in this app uses "?" for values (easy to read).
// PostgreSQL wants $1, $2, $3 ... so we convert them here.
function convertPlaceholders(sql) {
  let n = 0;
  return sql.replace(/\?/g, () => '$' + (++n));
}

// Run a query and return all rows (an array)
async function all(sql, params = [], client = pool) {
  const result = await client.query(convertPlaceholders(sql), params);
  return result.rows;
}

// Run a query and return the first row (or undefined)
async function get(sql, params = [], client = pool) {
  const rows = await all(sql, params, client);
  return rows[0];
}

// Run an INSERT / UPDATE / DELETE. Add "RETURNING id" to an INSERT to get the new id back.
async function run(sql, params = [], client = pool) {
  return client.query(convertPlaceholders(sql), params);
}

// Run several queries so that they ALL succeed, or NONE of them are saved.
// Usage:
//   await db.transaction(async (tx) => {
//     await tx.run('INSERT ...', [...]);
//     await tx.run('UPDATE ...', [...]);
//   });
async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const tx = {
      all: (sql, params) => all(sql, params, client),
      get: (sql, params) => get(sql, params, client),
      run: (sql, params) => run(sql, params, client)
    };
    const result = await work(tx);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Creates all tables if they don't exist yet. Called by setup-db.js and seed.js.
async function createTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      name          TEXT NOT NULL,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role          TEXT NOT NULL CHECK (role IN ('admin', 'volunteer', 'doctor'))
    );

    CREATE TABLE IF NOT EXISTS camps (
      id         SERIAL PRIMARY KEY,
      name       TEXT NOT NULL,
      location   TEXT NOT NULL,
      camp_date  TEXT NOT NULL,
      services   TEXT,
      status     TEXT NOT NULL DEFAULT 'active',   -- 'active' or 'closed'
      created_by INTEGER REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS patients (
      id      SERIAL PRIMARY KEY,
      name    TEXT NOT NULL,
      age     INTEGER,
      gender  TEXT,                                -- 'male', 'female' or 'other'
      phone   TEXT,
      address TEXT
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id         SERIAL PRIMARY KEY,
      camp_id    INTEGER NOT NULL REFERENCES camps(id),
      patient_id INTEGER NOT NULL REFERENCES patients(id),
      token_no   TEXT NOT NULL,                    -- e.g. "T-001"
      qr_data    TEXT,                             -- QR image stored as a data URL
      status     TEXT NOT NULL DEFAULT 'registered', -- registered -> vitals_done -> consulted
      created_at TEXT DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS'),
      UNIQUE (camp_id, token_no)                   -- token numbers are unique inside one camp
    );

    CREATE TABLE IF NOT EXISTS vitals (
      id              SERIAL PRIMARY KEY,
      registration_id INTEGER NOT NULL REFERENCES registrations(id),
      bp_sys          INTEGER,
      bp_dia          INTEGER,
      sugar           INTEGER,
      weight          DOUBLE PRECISION,
      height          DOUBLE PRECISION,
      temperature     DOUBLE PRECISION,
      is_high_risk    INTEGER DEFAULT 0,           -- 1 = yes, 0 = no
      recorded_by     INTEGER REFERENCES users(id),
      created_at      TEXT DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
    );

    CREATE TABLE IF NOT EXISTS consultations (
      id              SERIAL PRIMARY KEY,
      registration_id INTEGER NOT NULL REFERENCES registrations(id),
      doctor_id       INTEGER REFERENCES users(id),
      diagnosis       TEXT NOT NULL,
      prescription    TEXT,
      follow_up_date  TEXT,
      created_at      TEXT DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
    );

    -- Each registration gets a random, unguessable code. The QR code on the slip is a
    -- link to /p/<code>, so anyone can scan it with a phone camera to see live status,
    -- but nobody can guess the link of another patient.
    ALTER TABLE registrations ADD COLUMN IF NOT EXISTS public_code TEXT;
    UPDATE registrations SET public_code = substr(md5(random()::text || id::text), 1, 12)
      WHERE public_code IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_public_code ON registrations (public_code);

    -- Logins (used by connect-pg-simple in server.js)
    CREATE TABLE IF NOT EXISTS user_sessions (
      sid    VARCHAR NOT NULL PRIMARY KEY,
      sess   JSON NOT NULL,
      expire TIMESTAMP(6) NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_user_sessions_expire ON user_sessions (expire);

    -- Supabase also offers every table through its public web API.
    -- Turning on Row Level Security (with no rules) blocks that API completely.
    -- This app connects directly as the table owner, so it is not affected.
    ALTER TABLE users          ENABLE ROW LEVEL SECURITY;
    ALTER TABLE camps          ENABLE ROW LEVEL SECURITY;
    ALTER TABLE patients       ENABLE ROW LEVEL SECURITY;
    ALTER TABLE registrations  ENABLE ROW LEVEL SECURITY;
    ALTER TABLE vitals         ENABLE ROW LEVEL SECURITY;
    ALTER TABLE consultations  ENABLE ROW LEVEL SECURITY;
    ALTER TABLE user_sessions  ENABLE ROW LEVEL SECURITY;
  `);
}

module.exports = { pool, all, get, run, transaction, createTables };
