const Role = require('../models/Role');
const SystemConfig = require('../models/SystemConfig');
const env = require('../config/env');

const DEFAULT_ROLES = [
  {
    name: 'Administrator',
    description: 'Manages users, roles, system configuration, audit logs, and data retention.',
    permissions: [
      'users:read',
      'users:write',
      'roles:manage',
      'config:manage',
      'jobs:manage',
      'candidates:manage',
      'screening:run',
      'audit:read',
      'data:export',
      'data:delete',
    ],
  },
  {
    name: 'Recruiter',
    description: 'Creates and manages job postings, uploads/screens resumes, ranks candidates, and updates status.',
    permissions: [
      'jobs:manage',
      'candidates:manage',
      'resumes:upload',
      'screening:run',
      'workflow:update',
      'dashboard:read',
    ],
  },
  {
    name: 'Candidate',
    description: 'Submits resume/profile information and views their own application status.',
    permissions: [
      'jobs:read',
      'profile:manage_own',
      'resumes:upload_own',
      'status:read_own',
    ],
  },
];

async function ensureDefaults() {
  for (const roleDef of DEFAULT_ROLES) {
    await Role.updateOne(
      { name: roleDef.name },
      { $setOnInsert: roleDef },
      { upsert: true }
    );
  }

  let config = await SystemConfig.findOne({ key: 'global' });
  if (!config) {
    config = await SystemConfig.create({
      key: 'global',
      maxResumeSizeMB: env.maxResumeSizeMB,
      allowedFormats: ['pdf', 'docx'],
      aiMode: env.aiMode,
      aiModelVersion: env.aiModelVersion,
      smtpNotificationsEnabled: env.smtpEnabled,
    });
  }
  return config;
}

async function getGlobalConfig() {
  const config = await SystemConfig.findOne({ key: 'global' });
  if (config) return config;
  return ensureDefaults();
}

module.exports = {
  DEFAULT_ROLES,
  ensureDefaults,
  getGlobalConfig,
};
