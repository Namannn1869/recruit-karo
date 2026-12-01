# AI-Based Resume Screening and Recruitment System

A MERN-stack web application with a modular AI/NLP resume parsing and candidate-to-job matching service, built according to **SRS Version 1.0** (Team 16, KIET deemed to be University).

> **Decision-Support Policy:** AI screening scores are advisory assistance metrics only and may contain errors or omissions. Final shortlisting and hiring decisions remain with the human recruiter.

## Architecture Overview

- **Presentation Tier (`client/`)**: React.js (Vite) SPA with role-based navigation, form validation, upload progress tracking, candidate ranking, explainable AI breakdown, workflow timeline, and admin console.
- **Application Tier (`server/`)**: Node.js + Express.js REST API implementing:
  - JWT Authentication with session invalidation on logout + `bcryptjs` password hashing + server-side RBAC (`Administrator`, `Recruiter`, `Candidate`)
  - Job Management (create, edit, close/reopen, unique job codes)
  - Resume Upload & Parsing (`multer`, magic-byte validation, `pdf-parse`, `mammoth`, `RequiresReview` handling when unreadable)
  - Modular AI / NLP Screening Service (`local-nlp` TF-IDF + skill/experience matcher, or replaceable `external-http` AI microservice)
  - Candidate Ranking, Filtering & Workflow (`Applied` → `Screened` → `Shortlisted` → `Interview` → `Selected` / `Rejected` with `StatusHistory`)
  - Dashboard Summary, Search, Audit Logs, System Config, Optional SMTP Notifications, and JSON Backup Export
- **Data & AI Tier**: MongoDB (via Mongoose) + Local File Storage (`server/uploads/resumes/`) + Modular AI/NLP Client.

## Quick Start

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Configure environment (optional)
Copy `.env.example` to `.env` and adjust values if needed.
- If a local MongoDB instance (`mongodb://127.0.0.1:27017/ai_resume_screening`) or `docker compose up -d` is running, the server connects to it automatically.
- If local MongoDB is not running in development, the server automatically starts an embedded `mongodb-memory-server` (controlled by `ALLOW_MEMORY_FALLBACK=true`) and seeds sample data so you can evaluate immediately.

### 3. Run in development (API + React Vite SPA)
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/health`

### 4. Run automated tests
```bash
npm test
```

### 5. Production build & run
```bash
npm run build
npm start
```

## Demo Accounts (Auto-Seeded on Empty DB)
| Role | Email | Password |
| :--- | :--- | :--- |
| Administrator | `admin@recruitai.edu` | `Admin@123` |
| Recruiter / HR | `recruiter@recruitai.edu` | `Recruiter@123` |
| Candidate | `candidate@recruitai.edu` | `Candidate@123` |

## Documentation
- [User Guide](docs/USER_GUIDE.md)
- [Developer Documentation](docs/DEVELOPER_DOCS.md)
