const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema(
  {
    resumeCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    candidate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Candidate',
      default: null,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    originalFilename: {
      type: String,
      required: true,
    },
    storedFilename: {
      type: String,
      required: true,
    },
    storagePath: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    fileExtension: {
      type: String,
      enum: ['pdf', 'docx'],
      required: true,
    },
    fileSizeBytes: {
      type: Number,
      required: true,
    },
    parseStatus: {
      type: String,
      enum: ['Parsed', 'RequiresReview', 'Failed'],
      required: true,
      default: 'Parsed',
    },
    parseError: {
      type: String,
      default: null,
    },
    extractedText: {
      type: String,
      default: '',
    },
    parsedData: {
      name: { type: String, default: '' },
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      skills: { type: [String], default: [] },
      education: { type: [String], default: [] },
      experience: { type: [String], default: [] },
      estimatedYearsExperience: { type: Number, default: 0 },
      projects: { type: [String], default: [] },
      certifications: { type: [String], default: [] },
      summary: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Resume', resumeSchema);
