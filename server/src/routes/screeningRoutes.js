const express = require('express');
const Candidate = require('../models/Candidate');
const ScreeningResult = require('../models/ScreeningResult');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { runScreeningForCandidate } = require('../services/screeningService');
const { logAudit } = require('../services/auditService');
const { AppError } = require('../utils/errors');

const router = express.Router();

// POST /api/screening/run (FR-AI-01..07)
router.post(
  '/run',
  authenticate,
  authorizeRoles('Recruiter', 'Administrator'),
  async (req, res, next) => {
    try {
      const { candidateId, jobId } = req.body;
      if (!candidateId) {
        return next(new AppError('candidateId is required.', 400, 'CANDIDATE_REQUIRED'));
      }

      const screening = await runScreeningForCandidate({
        candidateId,
        jobId,
        requestedBy: req.user,
      });

      await logAudit({
        action: 'SCREENING_COMPLETED',
        actor: req.user._id,
        actorRole: req.user.role,
        targetType: 'ScreeningResult',
        targetId: screening._id,
        status: 'Success',
        httpStatus: 201,
        details: `Screening ${screening.screeningCode} completed with score ${screening.score}`,
        ipAddress: req.ip,
      });

      const populated = await ScreeningResult.findById(screening._id)
        .populate('candidate', 'candidateCode fullName email recruitmentStatus')
        .populate('job', 'jobCode title requiredSkills minimumExperience')
        .lean();

      return res.status(201).json({
        success: true,
        screening: populated,
      });
    } catch (err) {
      await logAudit({
        action: 'SCREENING_FAILED',
        actor: req.user._id,
        actorRole: req.user.role,
        targetType: 'Candidate',
        targetId: req.body?.candidateId || '',
        status: 'Failure',
        httpStatus: err.statusCode || 500,
        details: err.message,
        ipAddress: req.ip,
      });
      return next(err);
    }
  }
);

// POST /api/screening/batch (screen all parsed candidates for a given job)
router.post(
  '/batch',
  authenticate,
  authorizeRoles('Recruiter', 'Administrator'),
  async (req, res, next) => {
    try {
      const { jobId } = req.body;
      if (!jobId) {
        return next(new AppError('jobId is required.', 400, 'JOB_REQUIRED'));
      }

      const candidates = await Candidate.find({ job: jobId, requiresReview: false });
      const results = [];
      const errors = [];

      for (const cand of candidates) {
        try {
          const screening = await runScreeningForCandidate({
            candidateId: cand._id,
            jobId,
            requestedBy: req.user,
          });
          results.push({ candidateId: cand._id, screeningId: screening._id, score: screening.score });
        } catch (err) {
          errors.push({ candidateId: cand._id, error: err.message });
        }
      }

      return res.json({
        success: true,
        screenedCount: results.length,
        errorCount: errors.length,
        results,
        errors,
      });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/screening/job/:jobId
router.get(
  '/job/:jobId',
  authenticate,
  authorizeRoles('Recruiter', 'Administrator'),
  async (req, res, next) => {
    try {
      const screenings = await ScreeningResult.find({ job: req.params.jobId })
        .populate('candidate', 'candidateCode fullName email recruitmentStatus yearsOfExperience skills')
        .populate('job', 'jobCode title requiredSkills minimumExperience')
        .sort({ score: -1, screenedAt: -1 })
        .lean();

      return res.json({ success: true, screenings });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/screening/candidate/:candidateId
router.get('/candidate/:candidateId', authenticate, async (req, res, next) => {
  try {
    const candidate = await Candidate.findById(req.params.candidateId);
    if (!candidate) {
      return next(new AppError('Candidate not found.', 404, 'CANDIDATE_NOT_FOUND'));
    }

    if (
      req.user.role === 'Candidate' &&
      (!candidate.user || String(candidate.user) !== String(req.user._id))
    ) {
      return next(new AppError('Forbidden.', 403, 'FORBIDDEN'));
    }

    const screenings = await ScreeningResult.find({ candidate: candidate._id })
      .populate('job', 'jobCode title requiredSkills minimumExperience')
      .sort({ screenedAt: -1 })
      .lean();

    return res.json({ success: true, screenings });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
