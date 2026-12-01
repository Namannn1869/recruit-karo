const fs = require('fs');
const path = require('path');
const express = require('express');
const Candidate = require('../models/Candidate');
const Job = require('../models/Job');
const Resume = require('../models/Resume');
const ScreeningResult = require('../models/ScreeningResult');
const StatusHistory = require('../models/StatusHistory');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { createResumeUploadMiddleware, validateFileSignature } = require('../middleware/upload');
const { extractAndParseResume } = require('../services/resumeParser');
const { runScreeningForCandidate } = require('../services/screeningService');
const { sendStatusNotification } = require('../services/emailService');
const { logAudit } = require('../services/auditService');
const { generateCode } = require('../utils/codeGenerator');
const { AppError } = require('../utils/errors');

const router = express.Router();
const uploadResume = createResumeUploadMiddleware();

function canAccessCandidate(user, candidate) {
  if (user.role === 'Administrator' || user.role === 'Recruiter') return true;
  if (user.role === 'Candidate') {
    return candidate.user && String(candidate.user) === String(user._id);
  }
  return false;
}

// POST /api/candidates/upload (FR-RES-01..06, BR-04, BR-06, BR-07)
router.post('/upload', authenticate, uploadResume, async (req, res, next) => {
  const uploadedFile = req.file;
  try {
    if (!uploadedFile) {
      return next(
        new AppError('Please attach a valid PDF or DOCX resume file.', 400, 'FILE_REQUIRED')
      );
    }

    const { jobId, fullName, email, phone, notes, autoScreen } = req.body;
    if (!jobId) {
      fs.unlink(uploadedFile.path, () => {});
      return next(new AppError('Target jobId is required.', 400, 'JOB_REQUIRED'));
    }

    const job = await Job.findById(jobId);
    if (!job) {
      fs.unlink(uploadedFile.path, () => {});
      return next(new AppError('Selected job posting was not found.', 404, 'JOB_NOT_FOUND'));
    }

    // BR-06: Closed job cannot accept new applications
    if (job.status === 'Closed') {
      fs.unlink(uploadedFile.path, () => {});
      return next(
        new AppError(
          `Job '${job.title}' (${job.jobCode}) is Closed and not accepting new applications.`,
          400,
          'JOB_CLOSED'
        )
      );
    }

    const ext = path.extname(uploadedFile.originalname).toLowerCase().replace('.', '');
    const signatureValid = validateFileSignature(uploadedFile.path, ext);
    if (!signatureValid) {
      fs.unlink(uploadedFile.path, () => {});
      await logAudit({
        action: 'RESUME_REJECTED_INVALID_SIGNATURE',
        actor: req.user._id,
        actorRole: req.user.role,
        targetType: 'Job',
        targetId: job._id,
        status: 'Failure',
        httpStatus: 400,
        details: `Rejected invalid/corrupted ${ext.toUpperCase()} file signature`,
        ipAddress: req.ip,
      });
      return next(
        new AppError(
          `Uploaded file does not match a valid ${ext.toUpperCase()} file signature and was rejected.`,
          400,
          'CORRUPTED_OR_INVALID_FILE'
        )
      );
    }

    // Extract & parse text (FR-RES-03..06)
    const parseOutcome = await extractAndParseResume(uploadedFile.path, ext);
    const parsed = parseOutcome.parsedData;

    const resolvedName =
      (fullName && String(fullName).trim()) ||
      (parsed && parsed.name) ||
      (req.user.role === 'Candidate' ? req.user.name : '') ||
      path.parse(uploadedFile.originalname).name;

    const resolvedEmail =
      (email && String(email).trim().toLowerCase()) ||
      (parsed && parsed.email) ||
      (req.user.role === 'Candidate' ? req.user.email : '');

    if (!resolvedName || !resolvedEmail) {
      fs.unlink(uploadedFile.path, () => {});
      return next(
        new AppError(
          'Candidate name and email are required (could not be extracted automatically; please provide them in the form).',
          400,
          'VALIDATION_ERROR'
        )
      );
    }

    const candidate = await Candidate.create({
      candidateCode: generateCode('CND'),
      user: req.user.role === 'Candidate' ? req.user._id : null,
      job: job._id,
      fullName: resolvedName,
      email: resolvedEmail,
      phone: (phone && String(phone).trim()) || (parsed && parsed.phone) || '',
      skills: parsed ? parsed.skills : [],
      yearsOfExperience: parsed ? parsed.estimatedYearsExperience : 0,
      education: parsed ? parsed.education : [],
      experienceHighlights: parsed ? parsed.experience : [],
      projects: parsed ? parsed.projects : [],
      certifications: parsed ? parsed.certifications : [],
      recruitmentStatus: 'Applied',
      requiresReview: parseOutcome.parseStatus !== 'Parsed',
      notes: notes ? String(notes).trim() : '',
    });

    const resume = await Resume.create({
      resumeCode: generateCode('RES'),
      candidate: candidate._id,
      uploadedBy: req.user._id,
      originalFilename: uploadedFile.originalname,
      storedFilename: uploadedFile.filename,
      storagePath: uploadedFile.path,
      mimeType: uploadedFile.mimetype,
      fileExtension: ext,
      fileSizeBytes: uploadedFile.size,
      parseStatus: parseOutcome.parseStatus,
      parseError: parseOutcome.parseError,
      extractedText: parseOutcome.extractedText,
      parsedData: parsed || undefined,
    });

    candidate.latestResume = resume._id;
    await candidate.save();

    await StatusHistory.create({
      candidate: candidate._id,
      job: job._id,
      previousStatus: null,
      newStatus: 'Applied',
      changedBy: req.user._id,
      note:
        parseOutcome.parseStatus === 'Parsed'
          ? 'Resume uploaded and parsed successfully'
          : `Resume uploaded; marked for manual review (${parseOutcome.parseError})`,
      changedAt: new Date(),
    });

    await logAudit({
      action:
        parseOutcome.parseStatus === 'Parsed' ? 'RESUME_UPLOADED' : 'RESUME_PARSE_REVIEW',
      actor: req.user._id,
      actorRole: req.user.role,
      targetType: 'Candidate',
      targetId: candidate._id,
      status: 'Success',
      httpStatus: 201,
      details: `Resume ${resume.resumeCode} uploaded for job ${job.jobCode} (${parseOutcome.parseStatus})`,
      ipAddress: req.ip,
    });

    let screening = null;
    let screeningError = null;
    if (
      autoScreen === 'true' &&
      parseOutcome.parseStatus === 'Parsed' &&
      (req.user.role === 'Recruiter' || req.user.role === 'Administrator')
    ) {
      try {
        screening = await runScreeningForCandidate({
          candidateId: candidate._id,
          jobId: job._id,
          requestedBy: req.user,
        });
      } catch (err) {
        screeningError = err.message;
      }
    }

    const refreshedCandidate = await Candidate.findById(candidate._id)
      .populate('job', 'jobCode title status requiredSkills minimumExperience')
      .populate('latestResume', '-extractedText -storagePath')
      .populate('latestScreening');

    return res.status(201).json({
      success: true,
      candidate: refreshedCandidate,
      resume: {
        id: resume._id,
        resumeCode: resume.resumeCode,
        originalFilename: resume.originalFilename,
        parseStatus: resume.parseStatus,
        parseError: resume.parseError,
        parsedData: resume.parsedData,
      },
      screening,
      screeningError,
    });
  } catch (err) {
    if (uploadedFile && fs.existsSync(uploadedFile.path)) {
      fs.unlink(uploadedFile.path, () => {});
    }
    return next(err);
  }
});

// GET /api/candidates (FR-WF-01..03, BR-04)
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { jobId, status, minScore, minExperience, skill, q, requiresReview, sortBy, order } =
      req.query;
    const filter = {};

    // BR-04: Candidates can view/manage only their own submitted profile/resume records
    if (req.user.role === 'Candidate') {
      filter.user = req.user._id;
    }

    if (jobId) filter.job = jobId;
    if (status) filter.recruitmentStatus = status;
    if (requiresReview === 'true') filter.requiresReview = true;
    if (requiresReview === 'false') filter.requiresReview = false;

    if (minScore !== undefined && minScore !== '') {
      filter.latestScore = { $gte: Number(minScore) };
    }
    if (minExperience !== undefined && minExperience !== '') {
      filter.yearsOfExperience = { $gte: Number(minExperience) };
    }
    if (skill && String(skill).trim()) {
      const skillRegex = new RegExp(
        String(skill).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
      filter.skills = skillRegex;
    }
    if (q && String(q).trim()) {
      const qRegex = new RegExp(
        String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
      filter.$or = [{ fullName: qRegex }, { email: qRegex }, { candidateCode: qRegex }, { skills: qRegex }];
    }

    const sortDir = order === 'asc' ? 1 : -1;
    let sortSpec = { latestScore: -1, createdAt: -1 };
    if (sortBy === 'score') sortSpec = { latestScore: sortDir, createdAt: -1 };
    else if (sortBy === 'experience') sortSpec = { yearsOfExperience: sortDir, createdAt: -1 };
    else if (sortBy === 'name') sortSpec = { fullName: sortDir };
    else if (sortBy === 'createdAt') sortSpec = { createdAt: sortDir };

    const candidates = await Candidate.find(filter)
      .populate('job', 'jobCode title status requiredSkills minimumExperience')
      .populate('latestResume', 'resumeCode originalFilename fileExtension parseStatus parseError createdAt')
      .populate('latestScreening', 'screeningCode score matchedSkills missingSkills modelVersion screenedAt')
      .sort(sortSpec)
      .lean();

    return res.json({ success: true, candidates });
  } catch (err) {
    return next(err);
  }
});

// GET /api/candidates/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const candidate = await Candidate.findById(req.params.id)
      .populate('job')
      .populate('latestResume', '-storagePath')
      .populate('latestScreening')
      .lean();

    if (!candidate) {
      return next(new AppError('Candidate not found.', 404, 'CANDIDATE_NOT_FOUND'));
    }

    if (!canAccessCandidate(req.user, candidate)) {
      return next(
        new AppError('You are not authorized to access this candidate record.', 403, 'FORBIDDEN')
      );
    }

    const statusHistory = await StatusHistory.find({ candidate: candidate._id })
      .populate('changedBy', 'name role')
      .sort({ changedAt: -1 })
      .lean();

    const screeningHistory = await ScreeningResult.find({ candidate: candidate._id })
      .sort({ screenedAt: -1 })
      .lean();

    return res.json({
      success: true,
      candidate,
      statusHistory,
      screeningHistory,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/candidates/:id/resume/download (NFR-SEC-04)
router.get('/:id/resume/download', authenticate, async (req, res, next) => {
  try {
    const candidate = await Candidate.findById(req.params.id);
    if (!candidate) {
      return next(new AppError('Candidate not found.', 404, 'CANDIDATE_NOT_FOUND'));
    }
    if (!canAccessCandidate(req.user, candidate)) {
      return next(new AppError('Forbidden.', 403, 'FORBIDDEN'));
    }

    const resume = await Resume.findById(candidate.latestResume);
    if (!resume || !fs.existsSync(resume.storagePath)) {
      return next(new AppError('Original resume file not found in storage.', 404, 'FILE_NOT_FOUND'));
    }

    return res.download(resume.storagePath, resume.originalFilename);
  } catch (err) {
    return next(err);
  }
});

// PUT /api/candidates/:id (Candidate owns profile update BR-04, Recruiter/Admin updates details)
router.put('/:id', authenticate, async (req, res, next) => {
  try {
    const candidate = await Candidate.findById(req.params.id);
    if (!candidate) {
      return next(new AppError('Candidate not found.', 404, 'CANDIDATE_NOT_FOUND'));
    }
    if (!canAccessCandidate(req.user, candidate)) {
      return next(new AppError('Forbidden.', 403, 'FORBIDDEN'));
    }

    const { fullName, email, phone, skills, yearsOfExperience, notes } = req.body;
    if (fullName !== undefined && String(fullName).trim()) candidate.fullName = String(fullName).trim();
    if (email !== undefined && String(email).trim()) candidate.email = String(email).trim().toLowerCase();
    if (phone !== undefined) candidate.phone = String(phone).trim();
    if (Array.isArray(skills)) candidate.skills = skills.map((s) => String(s).trim()).filter(Boolean);
    if (yearsOfExperience !== undefined) {
      candidate.yearsOfExperience = Math.max(0, Number(yearsOfExperience) || 0);
    }
    if (notes !== undefined && req.user.role !== 'Candidate') {
      candidate.notes = String(notes).trim();
    }

    await candidate.save();
    return res.json({ success: true, candidate });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/candidates/:id/status (FR-WF-04, FR-WF-05)
router.patch(
  '/:id/status',
  authenticate,
  authorizeRoles('Recruiter', 'Administrator'),
  async (req, res, next) => {
    try {
      const { status, note } = req.body;
      if (!Candidate.RECRUITMENT_STATUSES.includes(status)) {
        return next(
          new AppError(
            `Invalid recruitment status. Allowed: ${Candidate.RECRUITMENT_STATUSES.join(', ')}.`,
            400,
            'INVALID_STATUS'
          )
        );
      }

      const candidate = await Candidate.findById(req.params.id).populate('job', 'title jobCode');
      if (!candidate) {
        return next(new AppError('Candidate not found.', 404, 'CANDIDATE_NOT_FOUND'));
      }

      const previousStatus = candidate.recruitmentStatus;
      candidate.recruitmentStatus = status;
      if (note !== undefined) candidate.notes = String(note).trim();
      await candidate.save();

      const historyEntry = await StatusHistory.create({
        candidate: candidate._id,
        job: candidate.job._id,
        previousStatus,
        newStatus: status,
        changedBy: req.user._id,
        note: note ? String(note).trim() : '',
        changedAt: new Date(),
      });

      await logAudit({
        action: 'STATUS_CHANGED',
        actor: req.user._id,
        actorRole: req.user.role,
        targetType: 'Candidate',
        targetId: candidate._id,
        status: 'Success',
        httpStatus: 200,
        details: `${candidate.candidateCode}: ${previousStatus} -> ${status}`,
        ipAddress: req.ip,
      });

      // Optional SMTP notification
      const notification = await sendStatusNotification({
        to: candidate.email,
        candidateName: candidate.fullName,
        jobTitle: candidate.job.title,
        newStatus: status,
      });

      return res.json({
        success: true,
        candidate,
        historyEntry,
        notification,
      });
    } catch (err) {
      return next(err);
    }
  }
);

// DELETE /api/candidates/:id (Section 6: Data retention & removal by authorized Administrator)
router.delete(
  '/:id',
  authenticate,
  authorizeRoles('Administrator'),
  async (req, res, next) => {
    try {
      const candidate = await Candidate.findById(req.params.id);
      if (!candidate) {
        return next(new AppError('Candidate not found.', 404, 'CANDIDATE_NOT_FOUND'));
      }

      const resumes = await Resume.find({ candidate: candidate._id });
      for (const resDoc of resumes) {
        if (resDoc.storagePath && fs.existsSync(resDoc.storagePath)) {
          fs.unlink(resDoc.storagePath, () => {});
        }
      }

      await Resume.deleteMany({ candidate: candidate._id });
      await ScreeningResult.deleteMany({ candidate: candidate._id });
      await StatusHistory.deleteMany({ candidate: candidate._id });
      await Candidate.deleteOne({ _id: candidate._id });

      await logAudit({
        action: 'CANDIDATE_DELETED',
        actor: req.user._id,
        actorRole: req.user.role,
        targetType: 'Candidate',
        targetId: candidate._id,
        status: 'Success',
        httpStatus: 200,
        details: `Removed candidate ${candidate.candidateCode} and associated files/records`,
        ipAddress: req.ip,
      });

      return res.json({
        success: true,
        message: 'Candidate and all associated records removed.',
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
