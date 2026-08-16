# Hospital Management System (MediCare HMS)

Enterprise-grade Hospital Management System with separate portals for **Patients**, **Doctors**, **Receptionists**, and **Admins**. Features smart live queue tracking, appointment booking, prescriptions, billing, loyalty discounts, and analytics.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, Tailwind CSS, Recharts, React Router |
| Backend | Node.js, Express 4, JWT, WebSocket |
| Real-time | WebSocket live queue updates |
| PDF | PDFKit prescription generation |
| Database | PostgreSQL |
| API | RESTful JSON APIs |

## Project Structure

```
dr/
├── backend/
│   ├── src/
│   │   ├── config/          # DB & JWT configuration
│   │   ├── controllers/     # Route handlers
│   │   ├── database/        # Schema, migrations, seed
│   │   ├── middleware/      # Auth, error handling
│   │   ├── routes/          # API routes
│   │   ├── services/        # Queue, billing, notifications
│   │   ├── app.js
│   │   └── server.js
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/      # Reusable UI components
│   │   ├── context/         # Auth & theme providers
│   │   ├── pages/           # Role-based portal pages
│   │   ├── services/        # API client
│   │   └── App.jsx
│   └── package.json
└── docs/
    ├── API.md               # REST API documentation
    └── ER_DIAGRAM.md        # Database ER diagram
```

## Docker Deployment (One Command)

The fastest way to run the entire stack:

```bash
docker compose up --build
```

This starts:
- **PostgreSQL** on port `5432`
- **Backend API + WebSocket** on port `5000`
- **Frontend (Nginx)** on port `80`

Open **http://localhost** and log in with demo credentials.

Stop the stack:
```bash
docker compose down
```

Remove volumes (reset database):
```bash
docker compose down -v
```

---

## Quick Start (Manual)

### Prerequisites

- Node.js 16+ (18+ recommended)
- PostgreSQL 14+

### 1. Database Setup

```bash
# Create PostgreSQL database
createdb hospital_management

# Or via psql
psql -U postgres -c "CREATE DATABASE hospital_management;"
```

### 2. Backend Setup

```bash
cd backend
cp .env.example .env
# Edit .env with your PostgreSQL credentials

npm install
npm run migrate
npm run seed
npm run dev
```

Backend runs at **http://localhost:5000**

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at **http://localhost:5173**

## Demo Credentials

All accounts use password: `Password@123`

| Role | Email |
|------|-------|
| Admin | admin@hospital.com |
| Doctor | dr.john@hospital.com |
| Receptionist | reception@hospital.com |
| Patient | patient@demo.com |

## Key Features

### Smart Live Queue System
- Real-time queue position and ETA via **WebSocket**
- Falls back to polling every 30 seconds if WebSocket disconnects
- Dynamic recalculation when consultations run long
- Doctor can call next, skip, pause/resume queue

### PDF Prescriptions
- Auto-generated on prescription creation
- Branded PDF with hospital header, medicines table, doctor signature
- Download from patient portal via `GET /api/prescriptions/:id/pdf`

### Patient Portal
- Search & filter doctors by specialization
- Book/cancel/reschedule appointments
- Live queue tracking with progress bar
- Prescriptions, bills, profile management

### Doctor Portal
- Dashboard with today's stats & revenue
- Live queue management
- Schedule configuration (sessions, breaks)
- Prescription writing, patient history

### Reception Portal
- Walk-in registration
- Payment collection
- Patient/doctor search
- Queue management

### Admin Portal
- Hospital-wide analytics with charts
- Doctor performance metrics
- Revenue & patient growth tracking
- System settings management

## API Documentation

See [docs/API.md](docs/API.md) for complete REST API reference.

## Database Schema

See [docs/ER_DIAGRAM.md](docs/ER_DIAGRAM.md) for entity relationship diagram.

## Production Deployment

### Option A: Render (public URL from GitHub — recommended)

This repo includes a [Render Blueprint](https://render.com/docs/blueprint-spec) (`render.yaml`) that deploys PostgreSQL + the full app on one public URL.

1. Push this repo to GitHub (if not already): `https://github.com/mahibargal/Hospital-Management`
2. Sign up at [render.com](https://render.com) and connect your GitHub account
3. **New → Blueprint** → select the `Hospital-Management` repo
4. Click **Apply** — Render creates the database and web service (~5–10 min first build)
5. Open the URL shown (e.g. `https://hospital-management-xxxx.onrender.com`)

Demo login (after seed): `admin@city-care.com` / `Password@123`  
City Care landing: `/city-care`

**Notes:**
- Free tier sleeps after ~15 min idle (first load may take ~30s)
- Free PostgreSQL expires after 90 days on Render — upgrade for production
- Uploaded files (logos) are ephemeral on free tier; use paid disk or S3 for production

Set `RUN_SEED=false` in Render env vars after first deploy to avoid re-seeding on restarts.

**Keep free tier awake (optional):** Render sleeps after ~15 min with no traffic. An in-app cron cannot prevent that — something **outside** Render must ping the server. This repo includes `.github/workflows/keep-render-alive.yml`, which hits `/api/health` every 10 minutes.

1. GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**
2. Name: `RENDER_APP_URL` — Value: `https://hospital-management-6gpv.onrender.com` (your Render URL, no trailing slash)
3. Push the workflow file to `main` — GitHub Actions runs automatically

Or use a free external monitor (e.g. [cron-job.org](https://cron-job.org), [UptimeRobot](https://uptimerobot.com)) to GET `https://your-app.onrender.com/api/health` every 5–10 minutes.

For production, Render **Starter ($7/mo)** keeps the service always on without pinging.

### Option B: Docker Compose (VPS / local server)

```bash
docker compose up --build -d
```

Open **http://your-server-ip** (port 80). Use a reverse proxy + Let's Encrypt for HTTPS.

### Option C: Manual

1. Set strong `JWT_SECRET` in production `.env`
2. Set `DATABASE_URL` or `DB_*` for PostgreSQL (SSL required on managed DBs)
3. Build frontend: `cd frontend && npm run build`
4. Copy `frontend/dist` to `backend/public` and set `SERVE_STATIC=true`
5. Run `npm run migrate`, `npm run seed`, `npm start` in `backend/`

## License

MIT
