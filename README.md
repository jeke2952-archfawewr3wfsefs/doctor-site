# Dr. Benali — Medical Appointment System

A full-stack doctor appointment booking system with a patient-facing site and a private doctor dashboard, both connected to the same Netlify Postgres database.

## 📁 Project Structure

```
doctor-site/
├── public/
│   ├── index.html          ← Patient website (public)
│   └── doctor.html         ← Doctor dashboard (private)
├── netlify/functions/
│   ├── db-init.js          ← Database setup (run once)
│   ├── appointments.js     ← Appointments CRUD API
│   ├── notifications.js    ← Notifications API
│   └── schedule.js         ← Doctor schedule API
├── netlify.toml            ← Netlify configuration
└── package.json
```

---

## 🚀 Deployment on Netlify

### Step 1 — Connect to Netlify

1. Push this folder to a **GitHub repository**
2. Go to [app.netlify.com](https://app.netlify.com) → **Add new site** → **Import from Git**
3. Select your repository
4. Build settings (should auto-detect from `netlify.toml`):
   - **Publish directory:** `public`
   - **Functions directory:** `netlify/functions`
5. Click **Deploy site**

---

### Step 2 — Enable Netlify Postgres (Database)

1. In your Netlify site dashboard, go to **Integrations** (or **Extensions**)
2. Find **Netlify Postgres** (powered by Neon) → click **Enable**
3. Follow the prompts to create a database
4. Netlify will automatically set the `DATABASE_URL` environment variable

---

### Step 3 — Install the Neon dependency

Netlify Functions need the `@neondatabase/serverless` package.

In your project root, run:
```bash
npm install @neondatabase/serverless
```

Then push the updated `package.json` and `node_modules` (or use a `.npmrc` and let Netlify install it).

Alternatively, add this to your `netlify.toml`:
```toml
[functions]
  node_bundler = "esbuild"
```

---

### Step 4 — Initialize the Database

After deployment, **call the init function once** to create the tables:

```
POST https://YOUR-SITE.netlify.app/.netlify/functions/db-init
```

You can do this via:
- Your browser: open `https://YOUR-SITE.netlify.app/.netlify/functions/db-init` (change to POST via curl or Postman)
- Or via curl: `curl -X POST https://YOUR-SITE.netlify.app/.netlify/functions/db-init`
- Or simply **visit your site** — the patient homepage calls `db-init` automatically on load

---

## 🔐 Doctor Login

The doctor dashboard is at `/doctor.html`

Default credentials (change these in `doctor.html`):
- **Username:** `doctor`
- **Password:** `doctor123`

> To change: open `doctor.html`, find `const DOCTOR_USER` and `const DOCTOR_PASS` and update the values.

> For production: move authentication to a Netlify Function with hashed passwords or use Netlify Identity.

---

## ✨ Features

### Patient Site (`index.html`)
- Hero with live "open/closed today" status
- Services & pricing in DZD
- Doctor diplomas & credentials
- Opening hours & contact info
- Appointment booking form
- "My Appointments" tracker by email
- Real-time notification panel (🔔) with unread badge
- Notifications for: created, approved, declined, rescheduled, cancelled, completed

### Doctor Dashboard (`doctor.html`)
- Secure login screen
- Dashboard with live stats (pending / approved / declined / total)
- Pending appointments shown immediately on login
- Full appointments list with tab filters
- Actions per appointment:
  - **Approve** (use patient's requested time)
  - **Approve with Custom Time** (pick a different date/time)
  - **Decline** (with optional reason)
  - **Reschedule** (new date + time)
  - **Cancel**
  - **Mark Complete**
- All actions send a notification to the patient
- **Visual calendar** showing all appointments by month
- **Schedule settings** — manage working hours blocks
- Auto-refresh every 30 seconds

---

## 🗄️ Database Tables

### `appointments`
| Column | Type | Description |
|--------|------|-------------|
| id | SERIAL | Primary key |
| patient_name | VARCHAR | Patient full name |
| patient_email | VARCHAR | Used for notifications |
| patient_phone | VARCHAR | Optional |
| appointment_type | VARCHAR | Type of visit |
| requested_date | DATE | Patient's preferred date |
| requested_time | TIME | Patient's preferred time |
| notes | TEXT | Patient notes |
| status | VARCHAR | pending / approved / declined / rescheduled / cancelled / completed |
| doctor_notes | TEXT | Doctor's message to patient |
| confirmed_date | DATE | Doctor's confirmed date |
| confirmed_time | TIME | Doctor's confirmed time |

### `notifications`
| Column | Type | Description |
|--------|------|-------------|
| id | SERIAL | Primary key |
| appointment_id | INT | Links to appointment |
| patient_email | VARCHAR | Target patient |
| type | VARCHAR | created / approved / declined / etc. |
| message | TEXT | Full notification text |
| read | BOOLEAN | Read status |

### `doctor_schedule`
| Column | Type | Description |
|--------|------|-------------|
| id | SERIAL | Primary key |
| day_of_week | INT | 1=Mon … 7=Sun |
| specific_date | DATE | For one-off blocks |
| start_time | TIME | Block start |
| end_time | TIME | Block end |
| is_available | BOOLEAN | true=open, false=blocked |
| label | VARCHAR | Display label |

---

## 🛠️ Customization

### Change doctor info
Edit `public/index.html`:
- Hero title, subtitle, and stats
- Services section (name, description, price)
- Diplomas section
- Hours table
- Contact info (address, phone, email)

### Change currency / locale
Search for `DZD` and replace with your currency.

### Add email notifications (optional)
Integrate [Netlify Emails](https://docs.netlify.com/netlify-labs/experimental-features/netlify-emails/) or a service like Resend/SendGrid in the `appointments.js` function after inserting a notification.

---

## 📞 Support

Built for Netlify deployment with Netlify Postgres (Neon). No external services required.
