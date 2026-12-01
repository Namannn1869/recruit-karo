const Candidate = require('../models/Candidate');
const Job = require('../models/Job');
const Resume = require('../models/Resume');
const ScreeningResult = require('../models/ScreeningResult');
const StatusHistory = require('../models/StatusHistory');
const { evaluateCandidateMatch } = require('../ai/aiClient');
const { generateCode } = require('../utils/codeGenerator');
const { AppError } = require('../utils/errors');

async function runScreeningForCandidate({ candidateId, jobId, requestedBy }) {
  const candidate = await Candidate.findById(candidateId);
  if (!candidate) {
    throw new AppError('Candidate record not found.', 404, 'CANDIDATE_NOT_FOUND');
  }

  const targetJobId = jobId || candidate.job;
  const job = await Job.findById(targetJobId);
  if (!job) {
    throw new AppError('Job posting not found.', 404, 'JOB_NOT_FOUND');
  }

  if (!candidate.latestResume) {
    throw new AppError(
      'Candidate does not have an uploaded resume to screen.',
      400,
      'RESUME_MISSING'
    );
  }

  const resume = await Resume.findById(candidate.latestResume);
  if (!resume) {
    throw new AppError('Resume record not found.', 404, 'RESUME_NOT_FOUND');
  }

  if (resume.parseStatus !== 'Parsed' || !resume.extractedText) {
    throw new AppError(
      'Resume requires manual review because readable text could not be extracted. Screening cannot run on an unreadable resume.',
      422,
      'RESUME_REQUIRES_REVIEW'
    );
  }

  // Call modular AI/NLP service (throws cleanly without mutating candidate/job if AI fails)
  const aiResult = await evaluateCandidateMatch({
    resumeText: resume.extractedText,
    parsedResume: resume.parsedData,
    job,
  });

  const screening = await ScreeningResult.create({
    screeningCode: generateCode('SCR'),
    candidate: candidate._id,
    resume: resume._id,
    job: job._id,
    requestedBy: requestedBy._id,
    score: aiResult.score,
    matchedSkills: aiResult.matchedSkills,
    missingSkills: aiResult.missingSkills,
    weakCriteria: aiResult.weakCriteria,
    matchingFactors: aiResult.matchingFactors,
    explanation: aiResult.explanation,
    modelVersion: aiResult.modelVersion,
    aiMode: aiResult.aiMode,
    processingMs: aiResult.processingMs,
    screenedAt: new Date(),
  });

  const previousStatus = candidate.recruitmentStatus;
  candidate.latestScreening = screening._id;
  candidate.latestScore = screening.score;
  if (candidate.recruitmentStatus === 'Applied') {
    candidate.recruitmentStatus = 'Screened';
    await StatusHistory.create({
      candidate: candidate._id,
      job: job._id,
      previousStatus,
      newStatus: 'Screened',
      changedBy: requestedBy._id,
      note: `Automated transition after AI screening (score: ${screening.score}/100)`,
      changedAt: new Date(),
    });
  }
  await candidate.save();

  return screening;
}

module.exports = { runScreeningForCandidate };
