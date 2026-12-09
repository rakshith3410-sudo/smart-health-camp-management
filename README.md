# healO

**healO** is a Smart Community Health Camp Management System.

A web app that replaces the paper registers used at free community medical camps.
It is a college mini-project built with **Node.js, Express, PostgreSQL (Supabase), and EJS**, and it can be hosted on **Vercel**.

## What it does

A patient moves through the camp in three steps, and the app tracks each one:

```
 Registered  ──►  Vitals done  ──►  Consulted
 (volunteer)      (volunteer)       (doctor)
```

1. **Registration**: a volunteer enters the patient's details. The app gives them a token (`T-001`, `T-002`, …) and a **QR code** on a printable slip.
   - The QR code is a real link (`https://your-site/p/<random code>`). Anyone can scan it with a normal phone camera to open a **live status page**: progress (Registered → Vitals → Doctor), how many people are ahead, and the follow-up date. The page refreshes itself every 15 seconds.
   - The code is random, so nobody can guess another patient's link. The page shows no phone number, address or diagnosis.
   - Staff who scan it while logged in also get buttons for the next step (enter vitals / start consultation).
2. **Check-in**: at the vitals desk, the volunteer scans the QR code with the in-app scanner (or types the token) to find the patient.
3. **Vitals**: the volunteer records BP, sugar, weight, height, and temperature. The app marks the patient **HIGH RISK** if BP ≥ 140/90 or sugar ≥ 200.
4. **Consultation**: the doctor sees a queue with high-risk patients at the top, then writes a diagnosis, a prescription, and an optional follow-up date.
5. **Reports**: the admin sees totals, the high-risk count, the gender split, and a chart.

## Roles

| Role      | Can do |
|-----------|--------|
| admin     | Create / close camps, view reports, register patients, view queue |
| volunteer | Register patients, print QR slips, check-in, enter vitals, view queue |
| doctor    | See patients whose vitals are done, write diagnosis + prescription |

There is no public sign-up. The users are created by `seed.js`.

## Tech stack

- Node.js + Express (web server)
- PostgreSQL hosted on Supabase, using the `pg` library
- EJS templates (HTML pages)
- `express-session` + `connect-pg-simple` (logins stored in the database) + `bcryptjs` (hashed passwords)
- `qrcode` (makes the QR images)
- html5-qrcode (QR scanner in the browser, loaded from a CDN)
- Chart.js (report chart, loaded from a CDN)

## How to install and run

You need **Node.js 18 or newer** (check with `node -v`) and a free **Supabase** project.

### 1. Get the database connection string

1. Create a project at [supabase.com](https://supabase.com). Note the **database password** you choose.
2. In the project, click **Connect** and copy the **Transaction pooler** connection string (it uses port **6543**).
3. In the string, replace `[YOUR-PASSWORD]` with your database password.

### 2. Run it on your laptop

```bash
cd health-camp
npm install        # 1. download the packages (only needed once)
cp .env.example .env   # 2. then open .env and paste your DATABASE_URL
node seed.js       # 3. create the tables, demo users, a camp and sample patients
node server.js     # 4. start the app
```

Then open **http://localhost:3000** in your browser.

> `node seed.js` deletes all data and rebuilds the demo, so you can run it any time to reset.
> To create the tables without demo data, run `npm run setup-db` instead.

### 3. Host it on Vercel

1. Run `node seed.js` (or `npm run setup-db`) once from your laptop, so the tables exist in Supabase.
2. On Vercel, import the GitHub repo. Keep **Root Directory** as `./` and the **Application Preset** as **Express**.
3. Under **Environment Variables**, add:
   - `DATABASE_URL`: the same Transaction pooler string as in your `.env`
   - `SESSION_SECRET`: any long random string
4. Click **Deploy**.

## Login credentials

| Role      | Email                | Password  |
|-----------|----------------------|-----------|
| Admin     | admin@camp.com       | admin123  |
| Volunteer | volunteer@camp.com   | vol123    |
| Doctor    | doctor@camp.com      | doc123    |

The demo data includes these tokens:

- `T-001`: vitals done, **high risk**
- `T-002`: vitals done
- `T-003`: consulted
- `T-004` and `T-005`: waiting for vitals

## Opening the app on a phone

Volunteers usually work on phones. To open the app on a phone:

1. Connect the **laptop and the phone to the same Wi-Fi**.
2. Find the laptop's IP address:
   - **Windows:** run `ipconfig` and look for **IPv4 Address** (e.g. `192.168.1.5`)
   - **Mac/Linux:** run `ifconfig` or `ip addr`
3. On the phone, open **http://192.168.1.5:3000** (use your own IP).
4. If it doesn't load, allow Node.js through the Windows Firewall. Windows usually asks the first time you run `node server.js`. Tick **Private networks** and click Allow.

### Note about the camera scanner

Browsers only allow **live camera** access on `https://` pages or on `localhost`.
That means:

- On the **laptop** (`http://localhost:3000/checkin`), the live camera scanner works.
- On a **phone** (`http://192.168.x.x:3000/checkin`), the browser blocks the live camera. Use one of these instead:
  - tap **"Scan an Image File"** on the scanner, take a photo of the QR slip, and it is read automatically, **or**
  - type the token in the box (`T-004`, `t-4`, or just `4` all work).

## Project structure

```
health-camp/
├── server.js            Starts Express and connects all the routes (exported for Vercel)
├── db.js                Connects to PostgreSQL, query helpers, creates the tables
├── setup-db.js          Creates the tables without deleting data
├── .env.example         Template for your .env file (DATABASE_URL, SESSION_SECRET)
├── helpers.js           Shared functions (active camp, token + QR, high-risk rule)
├── seed.js              Fills the database with demo data
├── middleware/
│   └── auth.js          requireLogin and requireRole
├── routes/
│   ├── auth.js          /login, /logout
│   ├── dashboard.js     /
│   ├── camps.js         /camps, /camps/new
│   ├── registrations.js /register, /registrations/:id/qr
│   ├── checkin.js       /checkin, /queue
│   ├── vitals.js        /vitals/:registrationId
│   ├── doctor.js        /doctor/queue, /consult/:registrationId
│   ├── reports.js       /reports
│   └── patient.js       /p/:code (public live status page opened by the QR code)
├── views/               EJS pages (+ partials/ for header, footer, badges)
└── public/
    ├── css/style.css    All the styling (mobile-first)
    └── js/app.js        Phone menu toggle and auto-hiding messages
```

## Database tables

- **users**: id, name, email, password_hash, role
- **camps**: id, name, location, camp_date, services, status (active/closed), created_by
- **patients**: id, name, age, gender, phone, address
- **registrations**: id, camp_id, patient_id, token_no, qr_data, status, created_at
- **vitals**: id, registration_id, bp_sys, bp_dia, sugar, weight, height, temperature, is_high_risk, recorded_by, created_at
- **consultations**: id, registration_id, doctor_id, diagnosis, prescription, follow_up_date, created_at

## Notes

- The "active camp" is the newest camp whose status is `active`. The dashboard, check-in, and queue pages all use it.
- Token numbers start again at `T-001` for every new camp.
- The QR link uses the address the slip was opened from. Open the app from your real site (e.g. the Vercel URL) before printing slips; a slip opened on `localhost` shows a warning, because a phone cannot open `localhost`. You can also set a `PUBLIC_URL` environment variable to force the address.
- The session secret comes from the `SESSION_SECRET` environment variable. Logins are stored in the `user_sessions` table.
- All tables have Row Level Security turned on, which blocks Supabase's public web API from reading them. The app connects directly as the table owner, so it is not affected.
