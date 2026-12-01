const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Role = require('../models/Role');
const TokenBlacklist = require('../models/TokenBlacklist');
const { authenticate } = require('../middleware/auth');
const { logAudit } = require('../services/auditService');
const { AppError } = require('../utils/errors');

const router = express.Router();

function issueToken(user) {
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      jti,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
  return { token, jti };
}

// POST /api/auth/register (FR-AUTH-01)
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return next(
        new AppError('Name, email, and password are required.', 400, 'MISSING_FIELDS')
      );
    }
    if (String(password).length < 6) {
      return next(
        new AppError('Password must be at least 6 characters long.', 400, 'WEAK_PASSWORD')
      );
    }

    const existing = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existing) {
      return next(new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS'));
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const candidateRole = await Role.findOne({ name: 'Candidate' });

    // Self-registration always assigns Candidate role; elevated roles require Administrator provisioning (BR-02)
    const user = await User.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      passwordHash,
      role: 'Candidate',
      roleRef: candidateRole ? candidateRole._id : undefined,
      lastLoginAt: new Date(),
    });

    const { token } = issueToken(user);

    await logAudit({
      action: 'AUTH_REGISTER',
      actor: user._id,
      actorRole: user.role,
      targetType: 'User',
      targetId: user._id,
      status: 'Success',
      httpStatus: 201,
      details: 'Candidate account registered',
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/login (FR-AUTH-02, FR-AUTH-05)
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return next(
        new AppError('Email and password are required.', 400, 'MISSING_CREDENTIALS')
      );
    }

    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select(
      '+passwordHash'
    );

    if (!user || !user.isActive) {
      await logAudit({
        action: 'AUTH_LOGIN_FAILED',
        actorRole: 'Anonymous',
        targetType: 'User',
        status: 'Failure',
        httpStatus: 401,
        details: 'Invalid credentials or inactive account',
        ipAddress: req.ip,
      });
      return next(new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS'));
    }

    const validPassword = await bcrypt.compare(String(password), user.passwordHash);
    if (!validPassword) {
      await logAudit({
        action: 'AUTH_LOGIN_FAILED',
        actor: user._id,
        actorRole: user.role,
        targetType: 'User',
        targetId: user._id,
        status: 'Failure',
        httpStatus: 401,
        details: 'Incorrect password attempt',
        ipAddress: req.ip,
      });
      return next(new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS'));
    }

    user.lastLoginAt = new Date();
    await user.save();

    const { token } = issueToken(user);

    await logAudit({
      action: 'AUTH_LOGIN',
      actor: user._id,
      actorRole: user.role,
      targetType: 'User',
      targetId: user._id,
      status: 'Success',
      httpStatus: 200,
      details: 'User logged in',
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/logout (FR-AUTH-06)
router.post('/logout', authenticate, async (req, res, next) => {
  try {
    const { jti, exp } = req.tokenPayload;
    if (jti) {
      const expiresAt = exp ? new Date(exp * 1000) : new Date(Date.now() + 12 * 3600 * 1000);
      await TokenBlacklist.updateOne(
        { jti },
        { $setOnInsert: { jti, userId: req.user._id, expiresAt } },
        { upsert: true }
      );
    }

    await logAudit({
      action: 'AUTH_LOGOUT',
      actor: req.user._id,
      actorRole: req.user.role,
      targetType: 'User',
      targetId: req.user._id,
      status: 'Success',
      httpStatus: 200,
      details: 'Session token invalidated',
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      message: 'Logged out successfully. Active token invalidated.',
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  return res.json({
    success: true,
    user: req.user.toSafeJSON(),
  });
});

module.exports = router;
