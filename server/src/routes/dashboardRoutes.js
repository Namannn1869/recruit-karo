const express = require('express');
const Job = require('../models/Job');
const Candidate = require('../models/Candidate');
const Resume = require('../models/Resume');
const ScreeningResult = require('../models/ScreeningResult');
const StatusHistory = require('../models/StatusHistory');
const { authenticate, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

// GET /api/dashboard/summary (FR-DASH-01, FR-DASH-03, FR-DASH-04, FR-DASH-05)
router.get(
  '/summary',
  authenticate,
  authorizeRoles('Recruiter', 'Administrator'),
  async (req, res, next) => {
    try {
      const [
        totalJobs,
        openJobs,
        closedJobs,
        totalCandidates,
        requiresReviewCount,
        totalScreenings,
        statusCountsAgg,
        scoreStatsAgg,
        jobPipelineAgg,
        recentActivity,
      ] = await Promise.all([
        Job.countDocuments(),
        Job.countDocuments({ status: 'Open' }),
        Job.countDocuments({ status: 'Closed' }),
        Candidate.countDocuments(),
        Resume.countDocuments({ parseStatus: 'RequiresReview' }),
        ScreeningResult.countDocuments(),
        Candidate.aggregate([{ $group: { _id: '$recruitmentStatus', count: { $sum: 1 } } }]),
        Candidate.aggregate([
          { $match: { latestScore: { $ne: null } } },
          {
            $group: {
              _id: null,
              avgScore: { $avg: '$latestScore' },
              maxScore: { $max: '$latestScore' },
              minScore: { $min: '$latestScore' },
              screenedCandidates: { $sum: 1 },
            },
          },
        ]),
        Candidate.aggregate([
          {
            $group: {
              _id: { job: '$job', status: '$recruitmentStatus' },
              count: { $sum: 1 },
            },
          },
        ]),
        StatusHistory.find()
          .populate('candidate', 'candidateCode fullName')
          .populate('job', 'jobCode title')
          .populate('changedBy', 'name role')
          .sort({ changedAt: -1 })
          .limit(8)
          .lean(),
      ]);

      const statusBreakdown = Candidate.RECRUITMENT_STATUSES.reduce((acc, s) => {
        acc[s] = 0;
        return acc;
      }, {});
      for (const row of statusCountsAgg) {
        statusBreakdown[row._id] = row.count;
      }

      const jobs = await Job.find().select('jobCode title status').sort({ createdAt: -1 }).lean();
      const jobBreakdownMap = new Map();
      for (const j of jobs) {
        jobBreakdownMap.set(String(j._id), {
          jobId: j._id,
          jobCode: j.jobCode,
          title: j.title,
          status: j.status,
          totalCandidates: 0,
          statuses: Candidate.RECRUITMENT_STATUSES.reduce((acc, s) => {
            acc[s] = 0;
            return acc;
          }, {}),
        });
      }
      for (const row of jobPipelineAgg) {
        const entry = jobBreakdownMap.get(String(row._id.job));
        if (entry) {
          entry.statuses[row._id.status] = row.count;
          entry.totalCandidates += row.count;
        }
      }

      const scoreStats = scoreStatsAgg[0] || {
        avgScore: null,
        maxScore: null,
        minScore: null,
        screenedCandidates: 0,
      };

      return res.json({
        success: true,
        summary: {
          jobs: { total: totalJobs, open: openJobs, closed: closedJobs },
          candidates: {
            total: totalCandidates,
            requiresReview: requiresReviewCount,
            screened: scoreStats.screenedCandidates,
          },
          screening: {
            totalRuns: totalScreenings,
            averageScore: scoreStats.avgScore !== null ? Math.round(scoreStats.avgScore) : null,
            highestScore: scoreStats.maxScore,
            lowestScore: scoreStats.minScore,
          },
          statusBreakdown,
          perJobBreakdown: Array.from(jobBreakdownMap.values()),
          recentActivity,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/dashboard/search (FR-DASH-02)
router.get(
  '/search',
  authenticate,
  authorizeRoles('Recruiter', 'Administrator'),
  async (req, res, next) => {
    try {
      const q = String(req.query.q || '').trim();
      if (!q) {
        return res.json({ success: true, jobs: [], candidates: [] });
      }
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

      const [jobs, candidates] = await Promise.all([
        Job.find({
          $or: [{ title: regex }, { jobCode: regex }, { requiredSkills: regex }, { department: regex }],
        })
          .limit(10)
          .lean(),
        Candidate.find({
          $or: [{ fullName: regex }, { email: regex }, { candidateCode: regex }, { skills: regex }],
        })
          .populate('job', 'jobCode title')
          .limit(15)
          .lean(),
      ]);

      return res.json({ success: true, jobs, candidates });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/dashboard/my-summary (for Candidate role)
router.get('/my-summary', authenticate, async (req, res, next) => {
  try {
    const [openJobsCount, myApplications] = await Promise.all([
      Job.countDocuments({ status: 'Open' }),
      Candidate.find({ user: req.user._id })
        .populate('job', 'jobCode title status department location')
        .populate('latestResume', 'resumeCode originalFilename parseStatus parseError')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    return res.json({
      success: true,
      summary: {
        openJobsCount,
        totalApplications: myApplications.length,
        applications: myApplications,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
