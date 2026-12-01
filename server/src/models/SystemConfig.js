const mongoose = require('mongoose');

const systemConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global',
    },
    maxResumeSizeMB: {
      type: Number,
      min: 1,
      max: 25,
      default: 5,
    },
    allowedFormats: {
      type: [String],
      default: ['pdf', 'docx'],
    },
    aiMode: {
      type: String,
      enum: ['local-nlp', 'external-http'],
      default: 'local-nlp',
    },
    aiModelVersion: {
      type: String,
      default: 'local-nlp-hybrid-v1.0',
    },
    smtpNotificationsEnabled: {
      type: Boolean,
      default: false,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SystemConfig', systemConfigSchema);
