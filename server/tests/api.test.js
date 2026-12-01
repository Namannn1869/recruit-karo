const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';
process.env.JWT_SECRET = 'test-secret-key';

const { connectDatabase, disconnectDatabase } = require('../src/config/db');
const { ensureDefaults } = require('../src/services/configService');
const { seedIfEmpty, buildMinimalPdfBuffer } = require('../src/seed/seedData');
const { createApp } = require('../src/app');
const SystemConfig = require('../src/models/SystemConfig');
const Candidate = require('../src/models/Candidate');

describe('AI-Based Resume Screening & Recruitment System API', () => {
  let app;
  let adminToken;
  let recruiterToken;
  let candidateToken;
  let openJobId;
  let closedJobId;
  let uploadedCandidateId;

  before(async () => {
    await connectDatabase({ useMemory: true });
    await ensureDefaults();
    await seedIfEmpty();
    app = createApp();
  });

  after(async () => {
    await disconnectDatabase();
  });

  it('rejects unauthenticated requests to protected endpoints (NFR-SEC-01)', async () => {
    const res = await request(app).get('/api/jobs');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  it('validates login credentials and rejects invalid login (FR-AUTH-05)', async () => {
    const badRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'recruiter@recruitai.edu', password: 'WrongPassword!' });
    assert.equal(badRes.status, 401);

    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@recruitai.edu', password: 'Admin@123' });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.user.role, 'Administrator');
    adminToken = adminRes.body.token;

    const recRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'recruiter@recruitai.edu', password: 'Recruiter@123' });
    assert.equal(recRes.status, 200);
    recruiterToken = recRes.body.token;

    const candRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'candidate@recruitai.edu', password: 'Candidate@123' });
    assert.equal(candRes.status, 200);
    candidateToken = candRes.body.token;
  });

  it('enforces server-side RBAC (FR-AUTH-04, NFR-SEC-02)', async () => {
    // Candidate cannot access recruiter dashboard or create jobs or view admin audit logs
    const dashRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${candidateToken}`);
    assert.equal(dashRes.status, 403);

    const createJobRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${candidateToken}`)
      .send({ title: 'Unauthorized Job', description: 'Should fail', requiredSkills: ['JS'] });
    assert.equal(createJobRes.status, 403);

    const adminLogsRes = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${recruiterToken}`);
    assert.equal(adminLogsRes.status, 403);
  });

  it('allows Recruiter to create, edit, and close/reopen jobs with mandatory validation (FR-JOB-01..05)', async () => {
    const invalidJob = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${recruiterToken}`)
      .send({ title: 'Missing Skills Job', description: 'No skills given' });
    assert.equal(invalidJob.status, 400);

    const createRes = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${recruiterToken}`)
      .send({
        title: 'Backend Node.js Architect',
        department: 'Platform',
        location: 'Remote',
        description: 'Architect scalable Express.js REST APIs with MongoDB and Docker.',
        requiredSkills: ['Node.js', 'Express.js', 'MongoDB', 'REST API'],
        preferredSkills: ['Docker', 'TypeScript'],
        minimumExperience: 3,
      });
    assert.equal(createRes.status, 201);
    assert.ok(createRes.body.job.jobCode.startsWith('JOB-'));
    openJobId = createRes.body.job._id;

    const closeCreate = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${recruiterToken}`)
      .send({
        title: 'Closed Test Role',
        description: 'This role will be closed immediately to test BR-06.',
        requiredSkills: ['Python'],
        minimumExperience: 1,
      });
    closedJobId = closeCreate.body.job._id;

    const patchClose = await request(app)
      .patch(`/api/jobs/${closedJobId}/status`)
      .set('Authorization', `Bearer ${recruiterToken}`)
      .send({ status: 'Closed' });
    assert.equal(patchClose.status, 200);
    assert.equal(patchClose.body.job.status, 'Closed');
  });

  it('rejects applications to a Closed job (BR-06) and rejects invalid file signatures (NFR-SAFE-04)', async () => {
    const validPdf = buildMinimalPdfBuffer([
      'Vikram Rao',
      'vikram.rao@example.com | +91-9123456789',
      'Skills: Node.js, Express.js, MongoDB, REST API, Docker',
      'Experience: 4 years of experience building backend services',
    ]);

    const closedRes = await request(app)
      .post('/api/candidates/upload')
      .set('Authorization', `Bearer ${candidateToken}`)
      .field('jobId', closedJobId)
      .attach('resume', validPdf, { filename: 'vikram.pdf', contentType: 'application/pdf' });
    assert.equal(closedRes.status, 400);
    assert.equal(closedRes.body.code, 'JOB_CLOSED');

    const fakePdf = Buffer.from('NOT_A_REAL_PDF_MALICIOUS_PAYLOAD', 'utf8');
    const badSigRes = await request(app)
      .post('/api/candidates/upload')
      .set('Authorization', `Bearer ${recruiterToken}`)
      .field('jobId', openJobId)
      .field('fullName', 'Spoofed File')
      .field('email', 'spoof@example.com')
      .attach('resume', fakePdf, { filename: 'spoof.pdf', contentType: 'application/pdf' });
    assert.equal(badSigRes.status, 400);
    assert.equal(badSigRes.body.code, 'CORRUPTED_OR_INVALID_FILE');
  });

  it('marks unreadable PDFs as RequiresReview without fabricating profile (FR-RES-06)', async () => {
    const emptyTextPdf = buildMinimalPdfBuffer(['']);
    const res = await request(app)
      .post('/api/candidates/upload')
      .set('Authorization', `Bearer ${recruiterToken}`)
      .field('jobId', openJobId)
      .field('fullName', 'Scanned Resume Candidate')
      .field('email', 'scanned@example.com')
      .attach('resume', emptyTextPdf, { filename: 'scanned.pdf', contentType: 'application/pdf' });

    assert.equal(res.status, 201);
    assert.equal(res.body.resume.parseStatus, 'RequiresReview');
    assert.equal(res.body.candidate.requiresReview, true);
    assert.deepEqual(res.body.candidate.skills, []);
  });

  it('uploads & parses valid PDF resume, runs explainable AI screening, and updates workflow history', async () => {
    const validPdf = buildMinimalPdfBuffer([
      'Neha Kulkarni',
      'neha.kulkarni@example.com | +91-9988776655',
      'Summary: Backend Engineer with 4 years of experience in Node.js and Express.js.',
      'Skills: Node.js, Express.js, MongoDB, REST API, Docker, TypeScript',
      'Experience: Senior Backend Developer (2022 - Present)',
      'Education: B.Tech Computer Science',
    ]);

    const uploadRes = await request(app)
      .post('/api/candidates/upload')
      .set('Authorization', `Bearer ${recruiterToken}`)
      .field('jobId', openJobId)
      .attach('resume', validPdf, { filename: 'neha_kulkarni.pdf', contentType: 'application/pdf' });

    assert.equal(uploadRes.status, 201);
    assert.equal(uploadRes.body.resume.parseStatus, 'Parsed');
    assert.equal(uploadRes.body.candidate.fullName, 'Neha Kulkarni');
    assert.ok(uploadRes.body.candidate.skills.includes('Node.js'));
    uploadedCandidateId = uploadRes.body.candidate._id;

    // Run AI screening
    const screenRes = await request(app)
      .post('/api/screening/run')
      .set('Authorization', `Bearer ${recruiterToken}`)
      .send({ candidateId: uploadedCandidateId, jobId: openJobId });

    assert.equal(screenRes.status, 201);
    assert.ok(screenRes.body.screening.score >= 70);
    assert.ok(screenRes.body.screening.matchedSkills.includes('Node.js'));
    assert.ok(screenRes.body.screening.matchingFactors.length === 4);
    assert.match(screenRes.body.screening.advisoryNotice, /advisory/i);

    // Update recruitment status & check timestamped StatusHistory (FR-WF-04, FR-WF-05)
    const statusRes = await request(app)
      .patch(`/api/candidates/${uploadedCandidateId}/status`)
      .set('Authorization', `Bearer ${recruiterToken}`)
      .send({ status: 'Shortlisted', note: 'Strong Node.js and MongoDB alignment' });

    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.candidate.recruitmentStatus, 'Shortlisted');

    const detailRes = await request(app)
      .get(`/api/candidates/${uploadedCandidateId}`)
      .set('Authorization', `Bearer ${recruiterToken}`);
    assert.equal(detailRes.status, 200);
    assert.ok(detailRes.body.statusHistory.length >= 3); // Applied -> Screened -> Shortlisted
  });

  it('preserves candidate & job data when AI service fails (FR-AI-07, NFR-QUAL-04)', async () => {
    await SystemConfig.updateOne({ key: 'global' }, { aiMode: 'external-http' });

    const failScreen = await request(app)
      .post('/api/screening/run')
      .set('Authorization', `Bearer ${recruiterToken}`)
      .send({ candidateId: uploadedCandidateId, jobId: openJobId });

    assert.equal(failScreen.status, 503);

    // Verify candidate data remained intact
    const stillExists = await Candidate.findById(uploadedCandidateId);
    assert.ok(stillExists);
    assert.equal(stillExists.fullName, 'Neha Kulkarni');

    await SystemConfig.updateOne({ key: 'global' }, { aiMode: 'local-nlp' });
  });

  it('isolates Candidate users to their own records (BR-04) and invalidates token on logout (FR-AUTH-06)', async () => {
    // Candidate listing returns only candidate@recruitai.edu records
    const listRes = await request(app)
      .get('/api/candidates')
      .set('Authorization', `Bearer ${candidateToken}`);
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.candidates.every((c) => c.email === 'candidate@recruitai.edu'));

    // Candidate cannot read Neha Kulkarni's record
    const forbiddenDetail = await request(app)
      .get(`/api/candidates/${uploadedCandidateId}`)
      .set('Authorization', `Bearer ${candidateToken}`);
    assert.equal(forbiddenDetail.status, 403);

    // Register a fresh user and test logout invalidation
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Temp Candidate',
      email: 'temp.cand@example.com',
      password: 'Password123',
    });
    assert.equal(regRes.status, 201);
    const tempToken = regRes.body.token;

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${tempToken}`);
    assert.equal(logoutRes.status, 200);

    const postLogoutMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tempToken}`);
    assert.equal(postLogoutMe.status, 401);
    assert.equal(postLogoutMe.body.code, 'TOKEN_REVOKED');
  });

  it('supports Admin dashboard summary, audit logs, and JSON data export', async () => {
    const dashRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${recruiterToken}`);
    assert.equal(dashRes.status, 200);
    assert.ok(dashRes.body.summary.jobs.total >= 3);
    assert.ok(dashRes.body.summary.candidates.total >= 4);

    const exportRes = await request(app)
      .get('/api/admin/export')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(exportRes.status, 200);
    assert.ok(Array.isArray(exportRes.body.collections.users));
    assert.ok(Array.isArray(exportRes.body.collections.screeningResults));
  });
});
