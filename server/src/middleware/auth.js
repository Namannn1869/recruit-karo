const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const TokenBlacklist = require('../models/TokenBlacklist');
const { AppError } = require('../utils/errors');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return next(new AppError('Authentication required. Please provide a valid Bearer token.', 401, 'AUTH_REQUIRED'));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwtSecret);
    } catch (err) {
      return next(new AppError('Invalid or expired authentication token.', 401, 'INVALID_TOKEN'));
    }

    if (decoded.jti) {
      const revoked = await TokenBlacklist.exists({ jti: decoded.jti });
      if (revoked) {
        return next(new AppError('Session has been logged out. Please sign in again.', 401, 'TOKEN_REVOKED'));
      }
    }

    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) {
      return next(new AppError('User account not found or deactivated.', 401, 'ACCOUNT_INACTIVE'));
    }

    req.user = user;
    req.tokenPayload = decoded;
    return next();
  } catch (err) {
    return next(err);
  }
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'AUTH_REQUIRED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Role '${req.user.role}' is not authorized for this operation.`,
          403,
          'FORBIDDEN'
        )
      );
    }
    return next();
  };
}

module.exports = {
  authenticate,
  authorizeRoles,
};
