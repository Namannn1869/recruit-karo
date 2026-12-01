const express = require('express');
const Job = require('../models/Job');
const Candidate = require('../models/Candidate');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { logAudit } = require('../services/auditService');
const { generateCode } = require('../utils/codeGenerator');
const { AppError } = require('../utils/errors');

const router = express.Router();

function parseSkillsInput(skills) {
  if (Array.isArray(skills)) {
    return skills.map((s) => String(s).trim()).filter(Boolean);
  }
  if (typeof skills === 'string') {
    return skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

// GET /api/jobs
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { status, q } = req.query;
    const filter = {};

    if (status && ['Open', 'Closed'].includes(status)) {
      filter.status = status;
    }

    if (q && String(q).trim()) {
      const regex = new RegExp(String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { title: regex },
        { jobCode: regex },
        { description: regex },
        { department: regex },
        { requiredSkills: regex },
      ];
    }

    const jobs = await Job.find(filter)
      .populate('createdBy', 'name email role')
      .sort({ createdAt: -1 })
      .lean();

    // Attach candidate counts for Recruiter/Administrator
    if (req.user.role !== 'Candidate') {
      const counts = await Candidate.aggregate([
        { $group: { _id: '$job', count: { $sum: 1 }, avgScore: { $avg: '$latestScore' } } },
      ]);
      const countMap = new Map(counts.map((c) => [String(c._id), c]));
      for (const job of jobs) {
        const stats = countMap.get(String(job._id));
        job.candidateCount = stats ? stats.count : 0;
        job.averageScore = stats && stats.avgScore !== null ? Math.round(stats.avgScore) : null;
      }
    }

    return res.json({ success: true, jobs });
  } catch (err) {
    return next(err);
  }
});

// GET /api/jobs/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id).populate('createdBy', 'name email role').lean();
    if (!job) {
      return next(new AppError('Job posting not found.', 404, 'JOB_NOT_FOUND'));
    }

    if (req.user.role !== 'Candidate') {
      const statusBreakdown = await Candidate.aggregate([
        { $match: { job: job._id } },
        { $group: { _id: '$recruitmentStatus', count: { $sum: 1 } } },
      ]);
      job.statusBreakdown = statusBreakdown.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {});
      job.candidateCount = statusBreakdown.reduce((sum, item) => sum + item.count, 0);
    }

    return res.json({ success: true, job });
  } catch (err) {
    return next(err);
  }
});

// POST /api/jobs (FR-JOB-01..05, BR-07)
router.post('/', authenticate, authorizeRoles('Recruiter', 'Administrator'), async (req, res, next) => {
  try {
    const {
      title,
      department,
      location,
      employmentType,
      description,
      requiredSkills,
      preferredSkills,
      minimumExperience,
      educationRequirement,
    } = req.body;

    const parsedRequired = parseSkillsInput(requiredSkills);
    if (!title || !description || parsedRequired.length === 0) {
      return next(
        new AppError(
          'Mandatory fields missing: title, description, and at least one required skill are required.',
          400,
          'VALIDATION_ERROR'
        )
      );
    }

    const job = await Job.create({
      jobCode: generateCode('JOB'),
      title: String(title).trim(),
      department: department ? String(department).trim() : 'Engineering',
      location: location ? String(location).trim() : 'Hybrid / On-site',
      employmentType: employmentType || 'Full-Time',
      description: String(description).trim(),
      requiredSkills: parsedRequired,
      preferredSkills: parseSkillsInput(preferredSkills),
      minimumExperience: Number(minimumExperience) >= 0 ? Number(minimumExperience) : 0,
      educationRequirement: educationRequirement
        ? String(educationRequirement).trim()
        : 'Bachelor degree or equivalent experience',
      status: 'Open',
      createdBy: req.user._id,
    });

    await logAudit({
      action: 'JOB_CREATED',
      actor: req.user._id,
      actorRole: req.user.role,
      targetType: 'Job',
      targetId: job._id,
      status: 'Success',
      httpStatus: 201,
      details: `Created job ${job.jobCode}`,
      ipAddress: req.ip,
    });

    return res.status(201).json({ success: true, job });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/jobs/:id (FR-JOB-01, FR-JOB-03)
router.put('/:id', authenticate, authorizeRoles('Recruiter', 'Administrator'), async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return next(new AppError('Job posting not found.', 404, 'JOB_NOT_FOUND'));
    }

    const {
      title,
      department,
      location,
      employmentType,
      description,
      requiredSkills,
      preferredSkills,
      minimumExperience,
      educationRequirement,
    } = req.body;

    const parsedRequired =
      requiredSkills !== undefined ? parseSkillsInput(requiredSkills) : job.requiredSkills;

    if (
      (title !== undefined && !String(title).trim()) ||
      (description !== undefined && !String(description).trim()) ||
      parsedRequired.length === 0
    ) {
      return next(
        new AppError(
          'Mandatory fields (title, description, requiredSkills) cannot be empty.',
          400,
          'VALIDATION_ERROR'
        )
      );
    }

    if (title !== undefined) job.title = String(title).trim();
    if (department !== undefined) job.department = String(department).trim();
    if (location !== undefined) job.location = String(location).trim();
    if (employmentType !== undefined) job.employmentType = employmentType;
    if (description !== undefined) job.description = String(description).trim();
    job.requiredSkills = parsedRequired;
    if (preferredSkills !== undefined) job.preferredSkills = parseSkillsInput(preferredSkills);
    if (minimumExperience !== undefined) {
      job.minimumExperience = Math.max(0, Number(minimumExperience) || 0);
    }
    if (educationRequirement !== undefined) {
      job.educationRequirement = String(educationRequirement).trim();
    }

    await job.save();

    await logAudit({
      action: 'JOB_UPDATED',
      actor: req.user._id,
      actorRole: req.user.role,
      targetType: 'Job',
      targetId: job._id,
      status: 'Success',
      httpStatus: 200,
      details: `Updated job ${job.jobCode}`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, job });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/jobs/:id/status (FR-JOB-01, FR-JOB-05, BR-06)
router.patch(
  '/:id/status',
  authenticate,
  authorizeRoles('Recruiter', 'Administrator'),
  async (req, res, next) => {
    try {
      const { status } = req.body;
      if (!['Open', 'Closed'].includes(status)) {
        return next(new AppError("Status must be 'Open' or 'Closed'.", 400, 'INVALID_STATUS'));
      }

      const job = await Job.findById(req.params.id);
      if (!job) {
        return next(new AppError('Job posting not found.', 404, 'JOB_NOT_FOUND'));
      }

      job.status = status;
      job.closedAt = status === 'Closed' ? new Date() : null;
      await job.save();

      await logAudit({
        action: status === 'Closed' ? 'JOB_CLOSED' : 'JOB_REOPENED',
        actor: req.user._id,
        actorRole: req.user.role,
        targetType: 'Job',
        targetId: job._id,
        status: 'Success',
        httpStatus: 200,
        details: `Job ${job.jobCode} status set to ${status}`,
        ipAddress: req.ip,
      });

      return res.json({ success: true, job });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
