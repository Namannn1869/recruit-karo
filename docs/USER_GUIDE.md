# User Guide — AI-Based Resume Screening and Recruitment System

## 1. Account Access & Roles
1. Open the web application and sign in at `/login`, or register a new **Candidate** account using the **Candidate Register** tab.
2. Three system roles are supported:
   - **Administrator**: Manages users, roles, system configuration (upload limits, AI engine mode), audit logs, candidate deletion, and JSON database exports.
   - **Recruiter / HR**: Creates and manages job postings, uploads and screens resumes, views ranked candidates and explainable AI breakdowns, and updates recruitment statuses.
   - **Candidate**: Views open job postings, uploads their resume to apply, and tracks their own application status.
3. Click **Logout** in the sidebar footer to terminate and invalidate your active JWT session.

## 2. Job Creation & Management
1. Navigate to **Job Management**.
2. Click **New Job Posting** (Recruiter/Admin) and fill in the mandatory fields: Title, Description, Required Skills (comma-separated), and Minimum Experience.
3. Use **Edit** to update requirements or **Close / Reopen** to control whether new applications are accepted. Closed jobs reject new resume submissions (`BR-06`).

## 3. Resume Upload & Parsing
1. Navigate to **Resume Upload**.
2. Select an **Open** job posting and attach a `.pdf` or `.docx` file.
3. Watch the live upload progress bar and parsing indicator.
4. If the resume contains machine-readable text, the parser extracts name, contact info, skills, education, experience, projects, and certifications.
5. If a file is corrupted, invalid, or lacks readable text (e.g., an empty/image-only file), it is either rejected or flagged as **RequiresReview** without fabricating profile attributes.

## 4. AI Screening & Explainability
1. From **Candidates & Ranking**, **Candidate Details**, or **Screening Results**, click **Screen** or **Run Batch Screen**.
2. Review the generated screening card:
   - Normalized **Match Score (0–100)**
   - **Matched Skills** vs. **Missing Skills**
   - **Matching Factors Breakdown** (Required Skills Coverage, Job Description NLP Similarity, Experience Alignment, Preferred Skills & Qualifications)
   - Model version & screening timestamp
3. **Important**: AI scores are advisory only (`BR-05` / `FR-AI-06`). Always inspect candidate details before making a recruitment decision.

## 5. Candidate Ranking & Status Management
1. Open **Candidates & Ranking** to filter by job, recruitment status, minimum AI score, minimum experience, skill, or search keywords, and sort by score, experience, name, or date.
2. Click **Details** on any candidate to download their original resume, update their status (`Applied`, `Screened`, `Shortlisted`, `Interview`, `Selected`, `Rejected`), attach a recruiter note, and inspect the timestamped **Recruitment Status History**.
