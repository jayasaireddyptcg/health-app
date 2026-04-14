# प् Prāna Health

AI-powered biomarker analysis for India. 105+ biomarkers, Gemini AI insights, geolocation lab matching.

## Stack
- **Backend**: FastAPI, SQLAlchemy 2.0 (async), PostgreSQL, Google Gemini
- **Frontend**: React 18, Vite, Tailwind CSS, Zustand
- **AI**: Two-pass Gemini (PDF→OCR→Analysis), 3-region fallback, BackgroundTasks (non-blocking)

## Structure (29 files)
```
backend/
  config.py      — Settings (pydantic-settings)
  db.py          — Database + all 7 models
  services.py    — Auth + Gemini AI + Lab matching
  main.py        — FastAPI app + all 22 routes
  seed.py        — Demo data (7 Indian labs, sample report)
  requirements.txt
  Dockerfile

frontend/
  src/pages/     — Landing, Auth, Subscribe, Dashboard, Schedule, LabDashboard, LabInfo
  src/components/ — Shared UI (Logo, Navbar, Cards, Buttons, StatusBadges)
  src/services/  — API client with JWT interceptors
  src/context/   — Auth store (Zustand)
```

## Quick Start
```bash
cp .env.example .env
docker-compose up -d db          # Start PostgreSQL
cd backend
pip install -r requirements.txt
python seed.py                    # Seed demo data
uvicorn main:app --reload         # Start API at :8000

cd ../frontend
npm install && npm run dev        # Start UI at :5173
```

## Demo Accounts
| Role | Email | Password |
|------|-------|----------|
| Patient | demo@pranahealth.in | demo1234 |
| Lab | lab1@pranahealth.in | lab12345 |
| Admin | admin@pranahealth.in | admin1234 |

## API: http://localhost:8000/api/docs

## AI Mode
- **Mock** (default): Leave `GCP_PROJECT_ID` empty. Returns pre-built analysis.
- **Real**: Set `GCP_PROJECT_ID` in `.env`. Gemini analyzes uploaded PDFs.
