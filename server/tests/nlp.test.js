const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseResumeText } = require('../src/services/resumeParser');
const { matchResumeWithJob } = require('../src/ai/localNlpMatcher');

describe('Resume Parser & Local AI/NLP Matcher Unit Tests', () => {
  it('extracts structured candidate fields from resume text', () => {
    const sample = `
      Ananya Verma
      ananya.verma@example.com | +91-9876501234
      Summary: Full Stack Engineer with 3 years of experience building scalable MERN apps.
      Skills: JavaScript, React.js, Node.js, Express.js, MongoDB, Docker, Git
      Experience:
      Software Engineer at TechNova (2023 - Present)
      Education:
      B.Tech in Computer Science, KIET Group of Institutions
      Projects:
      AI Resume Screening Platform using React and Node.js
      Certifications:
      AWS Certified Cloud Practitioner
    `;

    const parsed = parseResumeText(sample);
    assert.equal(parsed.name, 'Ananya Verma');
    assert.equal(parsed.email, 'ananya.verma@example.com');
    assert.ok(parsed.skills.includes('JavaScript'));
    assert.ok(parsed.skills.includes('React.js'));
    assert.ok(parsed.skills.includes('Node.js'));
    assert.ok(parsed.skills.includes('MongoDB'));
    assert.equal(parsed.estimatedYearsExperience, 3);
    assert.ok(parsed.education.length >= 1);
    assert.ok(parsed.projects.length >= 1);
    assert.ok(parsed.certifications.length >= 1);
  });

  it('computes explainable matching score with matched, missing, and factor breakdown', () => {
    const parsedResume = {
      skills: ['JavaScript', 'React.js', 'Node.js', 'MongoDB'],
      estimatedYearsExperience: 3,
      education: ['B.Tech Computer Science'],
      projects: ['Recruitment Portal'],
      certifications: [],
    };
    const job = {
      title: 'Full Stack MERN Engineer',
      description: 'Build REST APIs with Node.js, Express.js, MongoDB and React.js frontend.',
      requiredSkills: ['JavaScript', 'React.js', 'Node.js', 'Express.js', 'MongoDB'],
      preferredSkills: ['Docker', 'TypeScript'],
      minimumExperience: 2,
      educationRequirement: 'B.Tech',
    };

    const result = matchResumeWithJob({
      resumeText: 'Full Stack Developer experienced in JavaScript React.js Node.js MongoDB REST API',
      parsedResume,
      job,
    });

    assert.ok(result.score >= 60 && result.score <= 100);
    assert.ok(result.matchedSkills.includes('JavaScript'));
    assert.ok(result.missingSkills.includes('Express.js'));
    assert.equal(result.matchingFactors.length, 4);
    assert.ok(result.weakCriteria.some((w) => w.includes('Express.js')));
  });
});
