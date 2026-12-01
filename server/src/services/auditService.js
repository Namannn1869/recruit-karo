const AuditLog = require('../models/AuditLog');

/**
 * Persist an audit trail event without logging sensitive PII (such as resume body or phone numbers).
 */
async function logAudit({
  action,
  actor = null,
  actorRole = 'Anonymous',
  targetType = '',
  targetId = '',
  status = 'Success',
  httpStatus = 200,
  details = '',
  ipAddress = '',
}) {
  try {
    await AuditLog.create({
      action,
      actor: actor || null,
      actorRole: actorRole || 'Anonymous',
      targetType,
      targetId: targetId ? String(targetId) : '',
      status,
      httpStatus,
      details,
      ipAddress,
    });
  } catch (err) {
    // Audit logging should never crash the primary business workflow
    console.error('[AuditLog] Failed to record audit entry:', err.message);
  }
}

module.exports = { logAudit };
