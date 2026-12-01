const nodemailer = require('nodemailer');
const env = require('../config/env');
const { getGlobalConfig } = require('./configService');

/**
 * Optional SMTP notification service (Section 3.4 / Architecture Diagram).
 * Gracefully no-ops if SMTP is disabled or not configured.
 */
async function sendStatusNotification({ to, candidateName, jobTitle, newStatus }) {
  const config = await getGlobalConfig();
  if (!config.smtpNotificationsEnabled || !env.smtpHost || !to) {
    return { sent: false, reason: 'SMTP notifications disabled or unconfigured' };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined,
    });

    await transporter.sendMail({
      from: env.smtpFrom,
      to,
      subject: `Application Status Update: ${jobTitle}`,
      text: `Hello ${candidateName},\n\nYour application status for "${jobTitle}" has been updated to: ${newStatus}.\n\nRegards,\nRecruitment Team`,
    });

    return { sent: true };
  } catch (err) {
    console.warn('[EmailService] Notification skipped due to SMTP error:', err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { sendStatusNotification };
