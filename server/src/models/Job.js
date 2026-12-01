const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema(
  {
    jobCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Job title is required'],
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    department: {
      type: String,
      trim: true,
      default: 'Engineering',
    },
    location: {
      type: String,
      trim: true,
      default: 'Hybrid / On-site',
    },
    employmentType: {
      type: String,
      enum: ['Full-Time', 'Internship', 'Contract', 'Part-Time'],
      default: 'Full-Time',
    },
    description: {
      type: String,
      required: [true, 'Job description is required'],
      trim: true,
      minlength: 10,
    },
    requiredSkills: {
      type: [String],
      required: [true, 'At least one required skill must be provided'],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one required skill is mandatory',
      },
    },
    preferredSkills: {
      type: [String],
      default: [],
    },
    minimumExperience: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    educationRequirement: {
      type: String,
      trim: true,
      default: 'Bachelor degree or equivalent experience',
    },
    status: {
      type: String,
      enum: ['Open', 'Closed'],
      default: 'Open',
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    closedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

jobSchema.index({ title: 'text', description: 'text', requiredSkills: 'text' });

module.exports = mongoose.model('Job', jobSchema);
