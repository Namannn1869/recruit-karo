const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { getGlobalConfig } = require('../services/configService');
const { AppError } = require('../utils/errors');

fs.mkdirSync(env.uploadDir, { recursive: true });

const ALLOWED_MIME_BY_EXT = {
  pdf: ['application/pdf'],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream', // some browsers send generic mime for docx; magic bytes verify it
  ],
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(env.uploadDir, { recursive: true });
    cb(null, env.uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

function createResumeUploadMiddleware() {
  return async (req, res, next) => {
    try {
      const config = await getGlobalConfig();
      const maxSizeBytes = (config.maxResumeSizeMB || env.maxResumeSizeMB || 5) * 1024 * 1024;
      const allowedFormats = (config.allowedFormats && config.allowedFormats.length
        ? config.allowedFormats
        : ['pdf', 'docx']
      ).map((f) => f.toLowerCase());

      const upload = multer({
        storage,
        limits: { fileSize: maxSizeBytes, files: 1 },
        fileFilter: (reqFile, file, cb) => {
          const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
          if (!allowedFormats.includes(ext)) {
            return cb(
              new AppError(
                `Unsupported file type '.${ext || 'unknown'}'. Allowed formats: ${allowedFormats.join(', ').toUpperCase()}.`,
                400,
                'UNSUPPORTED_FILE_TYPE'
              )
            );
          }

          const validMimes = ALLOWED_MIME_BY_EXT[ext] || [];
          if (file.mimetype && !validMimes.includes(file.mimetype)) {
            return cb(
              new AppError(
                `Invalid MIME type '${file.mimetype}' for .${ext} resume.`,
                400,
                'INVALID_MIME_TYPE'
              )
            );
          }

          return cb(null, true);
        },
      }).single('resume');

      upload(req, res, (err) => {
        if (err) return next(err);
        return next();
      });
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Validate file magic bytes to reduce risk of spoofed or malicious uploads (NFR-SEC-06 / NFR-SAFE-04).
 */
function validateFileSignature(filePath, ext) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, buf, 0, 8, 0);
    if (bytesRead < 4) return false;

    if (ext === 'pdf') {
      return buf.subarray(0, 4).toString('ascii') === '%PDF';
    }
    if (ext === 'docx') {
      // ZIP header: PK\x03\x04
      return buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

module.exports = {
  createResumeUploadMiddleware,
  validateFileSignature,
};
