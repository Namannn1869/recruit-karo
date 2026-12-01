const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const { ensureDefaults } = require('../services/configService');
const User = require('../models/User');
const Role = require('../models/Role');
const Job = require('../models/Job');
const Candidate = require('../models/Candidate');
const Resume = require('../models/Resume');
const StatusHistory = require('../models/StatusHistory');
const { runScreeningForCandidate } = require('../services/screeningService');
const { generateCode } = require('../utils/codeGenerator');

/**
 * Generates a minimal valid PDF buffer containing readable ASCII text for demo/seeding.
 */
function buildMinimalPdfBuffer(lines) {
  const escaped = lines.map((l) =>
    l.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
  );
  const textOps = escaped
    .map((l, idx) => `(${l}) Tj 0 -16 Td`)
    .join('\n');
  const streamContent = `BT\n/F1 11 Tf\n50 760 Td\n${textOps}\nET`;

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

async function seedIfEmpty() {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) return { seeded: false };

  await ensureDefaults();
  fs.mkdirSync(env.uploadDir, { recursive: true });

  const adminRole = await Role.findOne({ name: 'Administrator' });
  const recruiterRole = await Role.findOne({ name: 'Recruiter' });
  const candidateRole = await Role.findOne({ name: 'Candidate' });

  const [adminUser, recruiterUser, candidateUser] = await User.create([
    {
      name: 'System Administrator',
      email: 'admin@recruitai.edu',
      passwordHash: await bcrypt.hash('Admin@123', 10),
      role: 'Administrator',
      roleRef: adminRole?._id,
    },
    {
      name: 'Priya Sharma (HR Recruiter)',
      email: 'recruiter@recruitai.edu',
      passwordHash: await bcrypt.hash('Recruiter@123', 10),
      role: 'Recruiter',
      roleRef: recruiterRole?._id,
    },
    {
      name: 'Aarav Mehta',
      email: 'candidate@recruitai.edu',
      passwordHash: await bcrypt.hash('Candidate@123', 10),
      role: 'Candidate',
      roleRef: candidateRole?._id,
    },
  ]);

  const [jobMern, jobMl, jobClosed] = await Job.create([
    {
      jobCode: 'JOB-2026-MERN01',
      title: 'Full Stack MERN Developer',
      department: 'Product Engineering',
      location: 'Noida / Hybrid',
      employmentType: 'Full-Time',
      description:
        'Build scalable web applications using MongoDB, Express.js, React.js, and Node.js. Design REST APIs, implement JWT role-based security, and integrate AI/NLP services.',
      requiredSkills: ['JavaScript', 'React.js', 'Node.js', 'Express.js', 'MongoDB', 'REST API'],
      preferredSkills: ['TypeScript', 'Docker', 'AWS', 'CI/CD'],
      minimumExperience: 2,
      educationRequirement: 'B.Tech / B.E. / MCA in Computer Science or related field',
      status: 'Open',
      createdBy: recruiterUser._id,
    },
    {
      jobCode: 'JOB-2026-AINLP1',
      title: 'Junior NLP & Backend Engineer',
      department: 'AI Systems',
      location: 'Bengaluru / Remote',
      employmentType: 'Full-Time',
      description:
        'Develop document parsing pipelines, skill extraction models, and REST microservices using Python or Node.js with MongoDB and NLP toolkits.',
      requiredSkills: ['Python', 'NLP', 'Node.js', 'MongoDB', 'REST API'],
      preferredSkills: ['Machine Learning', 'TensorFlow', 'Docker', 'Git'],
      minimumExperience: 1,
      educationRequirement: 'Bachelor degree in Computer Science / AI',
      status: 'Open',
      createdBy: recruiterUser._id,
    },
    {
      jobCode: 'JOB-2026-LEGACY',
      title: 'QA Automation Intern (Closed Cohort)',
      department: 'Quality Engineering',
      location: 'Remote',
      employmentType: 'Internship',
      description: 'Automated end-to-end regression testing for web dashboards and REST endpoints.',
      requiredSkills: ['JavaScript', 'Cypress', 'Testing', 'Git'],
      preferredSkills: ['Playwright', 'CI/CD'],
      minimumExperience: 0,
      status: 'Closed',
      closedAt: new Date(),
      createdBy: recruiterUser._id,
    },
  ]);

  const sampleCandidates = [
    {
      user: candidateUser._id,
      job: jobMern._id,
      fullName: 'Aarav Mehta',
      email: 'candidate@recruitai.edu',
      phone: '+91-9876543210',
      skills: ['JavaScript', 'React.js', 'Node.js', 'Express.js', 'MongoDB', 'REST API', 'Docker', 'Git'],
      yearsOfExperience: 2.5,
      education: ['B.Tech in Computer Science, KIET Group of Institutions (2023)'],
      experienceHighlights: ['Software Engineer at CloudStack Labs (2023 - Present)'],
      projects: ['AI Resume Screening & Recruitment Portal (MERN + NLP)'],
      certifications: ['MongoDB Certified Developer Associate'],
      resumeLines: [
        'Aarav Mehta',
        'candidate@recruitai.edu | +91-9876543210',
        'Summary: Full Stack Developer with 2.5 years of experience building MERN applications.',
        'Skills: JavaScript, React.js, Node.js, Express.js, MongoDB, REST API, Docker, Git',
        'Experience: Software Engineer at CloudStack Labs (2023 - Present)',
        'Education: B.Tech in Computer Science, KIET Group of Institutions',
        'Projects: AI Resume Screening Portal built with React, Express, and MongoDB',
      ],
      filename: 'aarav_mehta_resume.pdf',
      targetStatus: 'Shortlisted',
    },
    {
      user: null,
      job: jobMern._id,
      fullName: 'Riya Kapoor',
      email: 'riya.kapoor@example.com',
      phone: '+91-9811223344',
      skills: ['JavaScript', 'React.js', 'HTML', 'CSS', 'Git', 'Figma'],
      yearsOfExperience: 1,
      education: ['B.Tech Information Technology (2025)'],
      experienceHighlights: ['Frontend Intern at PixelCraft (6 months)'],
      projects: ['E-Commerce Storefront with React & Tailwind CSS'],
      certifications: ['Meta Front-End Developer Certificate'],
      resumeLines: [
        'Riya Kapoor',
        'riya.kapoor@example.com | +91-9811223344',
        'Summary: Frontend developer with 1 year of experience in React.js and UI design.',
        'Skills: JavaScript, React.js, HTML, CSS, Git, Figma',
        'Experience: Frontend Intern at PixelCraft (2024 - 2025)',
        'Education: B.Tech Information Technology',
      ],
      filename: 'riya_kapoor_resume.pdf',
      targetStatus: 'Screened',
    },
    {
      user: null,
      job: jobMl._id,
      fullName: 'Siddharth Nair',
      email: 'siddharth.nair@example.com',
      phone: '+91-9900112233',
      skills: ['Python', 'NLP', 'Machine Learning', 'Node.js', 'MongoDB', 'REST API', 'Docker'],
      yearsOfExperience: 2,
      education: ['M.Tech Data Science & AI (2024)'],
      experienceHighlights: ['NLP Engineer at TextIQ Analytics (2024 - Present)'],
      projects: ['Document Classification and Entity Extraction Microservice'],
      certifications: ['DeepLearning.AI NLP Specialization'],
      resumeLines: [
        'Siddharth Nair',
        'siddharth.nair@example.com | +91-9900112233',
        'Summary: NLP Engineer with 2 years of experience in text extraction and REST APIs.',
        'Skills: Python, NLP, Machine Learning, Node.js, MongoDB, REST API, Docker',
        'Experience: NLP Engineer at TextIQ Analytics (2024 - Present)',
        'Education: M.Tech Data Science & AI',
      ],
      filename: 'siddharth_nair_resume.pdf',
      targetStatus: 'Interview',
    },
  ];

  for (const item of sampleCandidates) {
    const storedFilename = `seed-${Date.now()}-${item.filename}`;
    const storagePath = path.join(env.uploadDir, storedFilename);
    const pdfBuf = buildMinimalPdfBuffer(item.resumeLines);
    fs.writeFileSync(storagePath, pdfBuf);

    const cand = await Candidate.create({
      candidateCode: generateCode('CND'),
      user: item.user,
      job: item.job,
      fullName: item.fullName,
      email: item.email,
      phone: item.phone,
      skills: item.skills,
      yearsOfExperience: item.yearsOfExperience,
      education: item.education,
      experienceHighlights: item.experienceHighlights,
      projects: item.projects,
      certifications: item.certifications,
      recruitmentStatus: 'Applied',
    });

    const resume = await Resume.create({
      resumeCode: generateCode('RES'),
      candidate: cand._id,
      uploadedBy: item.user || recruiterUser._id,
      originalFilename: item.filename,
      storedFilename,
      storagePath,
      mimeType: 'application/pdf',
      fileExtension: 'pdf',
      fileSizeBytes: pdfBuf.length,
      parseStatus: 'Parsed',
      extractedText: item.resumeLines.join('\n'),
      parsedData: {
        name: item.fullName,
        email: item.email,
        phone: item.phone,
        skills: item.skills,
        education: item.education,
        experience: item.experienceHighlights,
        estimatedYearsExperience: item.yearsOfExperience,
        projects: item.projects,
        certifications: item.certifications,
        summary: item.resumeLines[2] || '',
      },
    });

    cand.latestResume = resume._id;
    await cand.save();

    await StatusHistory.create({
      candidate: cand._id,
      job: item.job,
      previousStatus: null,
      newStatus: 'Applied',
      changedBy: item.user || recruiterUser._id,
      note: 'Initial application submitted',
    });

    await runScreeningForCandidate({
      candidateId: cand._id,
      jobId: item.job,
      requestedBy: recruiterUser,
    });

    if (item.targetStatus !== 'Screened') {
      const updated = await Candidate.findById(cand._id);
      const prev = updated.recruitmentStatus;
      updated.recruitmentStatus = item.targetStatus;
      await updated.save();
      await StatusHistory.create({
        candidate: cand._id,
        job: item.job,
        previousStatus: prev,
        newStatus: item.targetStatus,
        changedBy: recruiterUser._id,
        note: `Recruiter progressed candidate to ${item.targetStatus}`,
      });
    }
  }

  return { seeded: true };
}

if (require.main === module) {
  (async () => {
    try {
      await connectDatabase();
      const result = await seedIfEmpty();
      console.log('[Seed] Done:', result);
      await disconnectDatabase();
      process.exit(0);
    } catch (err) {
      console.error('[Seed] Failed:', err);
      process.exit(1);
    }
  })();
}

module.exports = { seedIfEmpty, buildMinimalPdfBuffer };
