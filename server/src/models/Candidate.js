const mongoose = require('mongoose');

const RECRUITMENT_STATUSES = [
  'Applied',
  'Screened',
  'Shortlisted',
  'Interview',
  'Selected',
  'Rejected',
];

const candidateSchema = new mongoose.Schema(
  {
    candidateCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
      index: true,
    },
    fullName: {
      type: String,
      required: [true, 'Candidate name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Candidate email is required'],
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    skills: {
      type: [String],
      default: [],
    },
    yearsOfExperience: {
      type: Number,
      min: 0,
      default: 0,
    },
    education: {
      type: [String],
      default: [],
    },
    experienceHighlights: {
      type: [String],
      default: [],
    },
    projects: {
      type: [String],
      default: [],
    },
    certifications: {
      type: [String],
      default: [],
    },
    latestResume: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      default: null,
    },
    latestScreening: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ScreeningResult',
      default: null,
    },
    latestScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
      index: true,
    },
    recruitmentStatus: {
      type: String,
      enum: RECRUITMENT_STATUSES,
      default: 'Applied',
      index: true,
    },
    requiresReview: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

candidateSchema.index({ fullName: 'text', email: 'text', skills: 'text' });

module.exports = mongoose.model('Candidate', candidateSchema);
module.exports.RECRUITMENT_STATUSES = RECRUITMENT_STATUSES;
