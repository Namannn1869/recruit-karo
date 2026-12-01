# Developer Documentation — AI-Based Resume Screening and Recruitment System

## 1. Architecture & Main Modules

```text
SE-PROJECT/
├── client/                  # Presentation Tier: React.js + Vite SPA
│   └── src/
│       ├── api/             # Fetch & XHR upload-progress client
│       ├── components/      # Sidebar Layout, StatusBadge, ScoreBadge
│       ├── context/         # AuthContext (JWT restore, login/register/logout)
│       └── pages/           # LoginRegister, Dashboard, Jobs, ResumeUpload, Candidates, CandidateDetail, Screening, Admin
└── server/                  # Application Tier: Node.js + Express.js REST API
    ├── src/
    │   ├── ai/              # Modular AI Client + Local NLP Matcher (TF-IDF + skills + experience)
    │   ├── config/          # Environment loader & Mongoose/MemoryDB connector
    │   ├── middleware/      # JWT Auth + Blacklist, RBAC guard, Multer + signature check, Error handler
    │   ├── models/          # Mongoose schemas (User, Role, TokenBlacklist, Job, Candidate, Resume, ScreeningResult, StatusHistory, AuditLog, SystemConfig)
    │   ├── routes/          # REST endpoints (/auth, /jobs, /candidates, /screening, /dashboard, /admin)
    │   ├── seed/            # Initial demo users, jobs, PDF resumes, screenings
    │   └── services/        # Resume parser (pdf-parse, mammoth), Screening orchestrator, Audit, Config, Optional SMTP
    └── tests/               # Automated integration & unit tests (node --test + supertest)
```

## 2. Database Entities (MongoDB / Mongoose)
- **Role** (`roles`): RBAC role definitions (`Administrator`, `Recruiter`, `Candidate`) and permission arrays.
- **User** (`users`): Account credentials (`passwordHash` via bcryptjs, `select: false`), role, active state.
- **TokenBlacklist** (`tokenblacklists`): Revoked JWT `jti` identifiers with TTL expiry for logout invalidation.
- **Job** (`jobs`): Unique `jobCode`, title, description, `requiredSkills`, `preferredSkills`, `minimumExperience`, `status` (`Open` | `Closed`).
- **Candidate** (`candidates`): Unique `candidateCode`, link to `User` (optional) and `Job`, extracted profile summary, `latestResume`, `latestScreening`, `latestScore`, `recruitmentStatus`.
- **Resume** (`resumes`): Unique `resumeCode`, original file metadata, storage path, `parseStatus` (`Parsed` | `RequiresReview` | `Failed`), `extractedText`, `parsedData`.
- **ScreeningResult** (`screeningresults`): Unique `screeningCode`, `score` (0–100), `matchedSkills`, `missingSkills`, `weakCriteria`, `matchingFactors`, `explanation`, `advisoryNotice`, `modelVersion`, `screenedAt`.
- **StatusHistory** (`statushistories`): Timestamped workflow transition records (`previousStatus`, `newStatus`, `changedBy`, `note`, `changedAt`).
- **AuditLog** (`auditlogs`): Security and action audit trail without unnecessary PII.
- **SystemConfig** (`systemconfigs`): Global admin settings (`maxResumeSizeMB`, `allowedFormats`, `aiMode`, `aiModelVersion`, `smtpNotificationsEnabled`).

## 3. REST API Endpoints
- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Jobs**: `GET /api/jobs`, `GET /api/jobs/:id`, `POST /api/jobs`, `PUT /api/jobs/:id`, `PATCH /api/jobs/:id/status`
- **Candidates & Resumes**: `POST /api/candidates/upload`, `GET /api/candidates`, `GET /api/candidates/:id`, `GET /api/candidates/:id/resume/download`, `PUT /api/candidates/:id`, `PATCH /api/candidates/:id/status`, `DELETE /api/candidates/:id`
- **AI Screening**: `POST /api/screening/run`, `POST /api/screening/batch`, `GET /api/screening/job/:jobId`, `GET /api/screening/candidate/:candidateId`
- **Dashboard & Search**: `GET /api/dashboard/summary`, `GET /api/dashboard/search`, `GET /api/dashboard/my-summary`
- **Admin**: `GET /api/admin/users`, `POST /api/admin/users`, `PATCH /api/admin/users/:id/role`, `GET /api/admin/roles`, `GET /api/admin/config`, `PUT /api/admin/config`, `GET /api/admin/audit-logs`, `GET /api/admin/export`

## 4. AI Processing Workflow & Modularity
1. **Upload Validation**: `multer` enforces allowed extensions (`pdf`, `docx`), MIME types, and configured max size. `validateFileSignature` inspects magic bytes (`%PDF` / `PK\x03\x04`).
2. **Text Extraction & Parsing**: `pdf-parse` or `mammoth` extracts raw text. If fewer than 20 non-whitespace characters are extracted, the resume is marked `RequiresReview` without fabricating fields.
3. **Modular AI Client (`server/src/ai/aiClient.js`)**:
   - In `local-nlp` mode, `localNlpMatcher.js` computes weighted scoring: Required Skills Coverage (50%), TF-IDF Cosine JD Similarity (25%), Experience Alignment (15%), and Preferred Skills & Qualifications (10%).
   - In `external-http` mode, the client posts `{ resumeText, parsedResume, job }` to `AI_SERVICE_URL` with timeout protection; failures return `502`/`503` without corrupting or deleting candidate/job records.
