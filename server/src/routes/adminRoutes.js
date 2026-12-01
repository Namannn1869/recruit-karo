const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Role = require('../models/Role');
const Job = require('../models/Job');
const Candidate = require('../models/Candidate');
const Resume = require('../models/Resume');
const ScreeningResult = require('../models/ScreeningResult');
const StatusHistory = require('../models/StatusHistory');
const AuditLog = require('../models/AuditLog');
const SystemConfig = require('../models/SystemConfig');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { getGlobalConfig } = require('../services/configService');
const { logAudit } = require('../services/auditService');
const { AppError } = require('../utils/errors');

const router = express.Router();

// All routes in this module require Administrator role (BR-02, NFR-SEC-02)
router.use(authenticate, authorizeRoles('Administrator'));

// GET /api/admin/users
router.get('/users', async (req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    return res.json({
      success: true,
      users: users.map((u) => u.toSafeJSON()),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/users (FR-AUTH-01 provisioning)
router.post('/users', async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password || !role) {
      return next(
        new AppError('Name, email, password, and role are required.', 400, 'MISSING_FIELDS')
      );
    }
    if (!['Administrator', 'Recruiter', 'Candidate'].includes(role)) {
      return next(new AppError('Invalid role specified.', 400, 'INVALID_ROLE'));
    }
    if (String(password).length < 6) {
      return next(new AppError('Password must be at least 6 characters.', 400, 'WEAK_PASSWORD'));
    }

    const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existing) {
      return next(new AppError('Email already registered.', 409, 'EMAIL_EXISTS'));
    }

    const roleDoc = await Role.findOne({ name: role });
    const passwordHash = await bcrypt.hash(String(password), 10);

    const user = await User.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      passwordHash,
      role,
      roleRef: roleDoc ? roleDoc._id : undefined,
    });

    await logAudit({
      action: 'USER_PROVISIONED',
      actor: req.user._id,
      actorRole: req.user.role,
      targetType: 'User',
      targetId: user._id,
      status: 'Success',
      httpStatus: 201,
      details: `Provisioned user with role ${role}`,
      ipAddress: req.ip,
    });

    return res.status(201).json({ success: true, user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/admin/users/:id/role
router.patch('/users/:id/role', async (req, res, next) => {
  try {
    const { role, isActive } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) {
      return next(new AppError('User not found.', 404, 'USER_NOT_FOUND'));
    }

    if (role !== undefined) {
      if (!['Administrator', 'Recruiter', 'Candidate'].includes(role)) {
        return next(new AppError('Invalid role.', 400, 'INVALID_ROLE'));
      }
      const roleDoc = await Role.findOne({ name: role });
      user.role = role;
      user.roleRef = roleDoc ? roleDoc._id : undefined;
    }

    if (isActive !== undefined) {
      if (String(user._id) === String(req.user._id) && isActive === false) {
        return next(
          new AppError('Administrator cannot deactivate their own active account.', 400, 'SELF_DEACTIVATE')
        );
      }
      user.isActive = Boolean(isActive);
    }

    await user.save();

    await logAudit({
      action: 'ROLE_UPDATED',
      actor: req.user._id,
      actorRole: req.user.role,
      targetType: 'User',
      targetId: user._id,
      status: 'Success',
      httpStatus: 200,
      details: `Updated user role=${user.role}, active=${user.isActive}`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/roles
router.get('/roles', async (req, res, next) => {
  try {
    const roles = await Role.find().lean();
    return res.json({ success: true, roles });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/config
router.get('/config', async (req, res, next) => {
  try {
    const config = await getGlobalConfig();
    return res.json({ success: true, config });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/admin/config
router.put('/config', async (req, res, next) => {
  try {
    const config = await getGlobalConfig();
    const { maxResumeSizeMB, allowedFormats, aiMode, aiModelVersion, smtpNotificationsEnabled } =
      req.body;

    if (maxResumeSizeMB !== undefined) {
      const size = Number(maxResumeSizeMB);
      if (Number.isNaN(size) || size < 1 || size > 25) {
        return next(
          new AppError('maxResumeSizeMB must be between 1 and 25.', 400, 'INVALID_CONFIG')
        );
      }
      config.maxResumeSizeMB = size;
    }

    if (Array.isArray(allowedFormats) && allowedFormats.length > 0) {
      const filtered = allowedFormats
        .map((f) => String(f).toLowerCase().trim())
        .filter((f) => ['pdf', 'docx'].includes(f));
      if (filtered.length === 0) {
        return next(new AppError('At least one valid format (pdf, docx) required.', 400, 'INVALID_CONFIG'));
      }
      config.allowedFormats = Array.from(new Set(filtered));
    }

    if (aiMode !== undefined) {
      if (!['local-nlp', 'external-http'].includes(aiMode)) {
        return next(new AppError('Invalid aiMode.', 400, 'INVALID_CONFIG'));
      }
      config.aiMode = aiMode;
    }

    if (aiModelVersion !== undefined && String(aiModelVersion).trim()) {
      config.aiModelVersion = String(aiModelVersion).trim();
    }

    if (smtpNotificationsEnabled !== undefined) {
      config.smtpNotificationsEnabled = Boolean(smtpNotificationsEnabled);
    }

    config.updatedBy = req.user._id;
    await config.save();

    await logAudit({
      action: 'CONFIG_UPDATED',
      actor: req.user._id,
      actorRole: req.user.role,
      targetType: 'SystemConfig',
      targetId: config._id,
      status: 'Success',
      httpStatus: 200,
      details: `Updated config (maxMB=${config.maxResumeSizeMB}, aiMode=${config.aiMode})`,
      ipAddress: req.ip,
    });

    return res.json({ success: true, config });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/audit-logs (NFR-SEC-07)
router.get('/audit-logs', async (req, res, next) => {
  try {
    const limit = Math.min(100, Number(req.query.limit) || 50);
    const logs = await AuditLog.find()
      .populate('actor', 'name email role')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return res.json({ success: true, logs });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/export (Section 6: backup/export project data during development)
router.get('/export', async (req, res, next) => {
  try {
    const [roles, users, jobs, candidates, resumes, screeningResults, statusHistory, config] =
      await Promise.all([
        Role.find().lean(),
        User.find().select('-passwordHash').lean(),
        Job.find().lean(),
        Candidate.find().lean(),
        Resume.find().select('-extractedText').lean(),
        ScreeningResult.find().lean(),
        StatusHistory.find().lean(),
        SystemConfig.find().lean(),
      ]);

    await logAudit({
      action: 'DATA_EXPORTED',
      actor: req.user._id,
      actorRole: req.user.role,
      targetType: 'Database',
      status: 'Success',
      httpStatus: 200,
      details: 'Exported JSON backup of project collections',
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      exportedAt: new Date().toISOString(),
      collections: {
        roles,
        users,
        jobs,
        candidates,
        resumes,
        screeningResults,
        statusHistory,
        systemConfig: config,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
