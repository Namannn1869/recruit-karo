const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

module.exports = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ai_resume_screening',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  allowMemoryFallback: process.env.ALLOW_MEMORY_FALLBACK !== 'false',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-before-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  maxResumeSizeMB: Number(process.env.MAX_RESUME_SIZE_MB) || 5,
  aiMode: process.env.AI_MODE || 'local-nlp',
  aiModelVersion: process.env.AI_MODEL_VERSION || 'local-nlp-hybrid-v1.0',
  aiServiceUrl: process.env.AI_SERVICE_URL || '',
  aiServiceApiKey: process.env.AI_SERVICE_API_KEY || '',
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS) || 8000,
  smtpEnabled: process.env.SMTP_ENABLED === 'true',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || 'noreply@recruitai.local',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  uploadDir: path.resolve(__dirname, '../../uploads/resumes'),
};
