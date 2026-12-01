const mongoose = require('mongoose');

const matchingFactorSchema = new mongoose.Schema(
  {
    factor: { type: String, required: true },
    weight: { type: Number, required: true },
    score: { type: Number, required: true },
    detail: { type: String, required: true },
  },
  { _id: false }
);

const screeningResultSchema = new mongoose.Schema(
  {
    screeningCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    candidate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Candidate',
      required: true,
      index: true,
    },
    resume: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      required: true,
    },
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
      index: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    score: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    matchedSkills: {
      type: [String],
      default: [],
    },
    missingSkills: {
      type: [String],
      default: [],
    },
    weakCriteria: {
      type: [String],
      default: [],
    },
    matchingFactors: {
      type: [matchingFactorSchema],
      default: [],
    },
    explanation: {
      type: String,
      default: '',
    },
    advisoryNotice: {
      type: String,
      default:
        'Decision-support notice: AI screening results are advisory and may contain errors or omissions. The final hiring decision remains with the human recruiter.',
    },
    modelVersion: {
      type: String,
      required: true,
    },
    aiMode: {
      type: String,
      default: 'local-nlp',
    },
    processingMs: {
      type: Number,
      default: 0,
    },
    screenedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ScreeningResult', screeningResultSchema);
