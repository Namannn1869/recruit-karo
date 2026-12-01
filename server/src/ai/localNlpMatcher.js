const natural = require('natural');

const SKILL_SYNONYMS = {
  js: 'javascript',
  'node.js': 'nodejs',
  node: 'nodejs',
  'react.js': 'react',
  reactjs: 'react',
  'express.js': 'express',
  expressjs: 'express',
  'next.js': 'nextjs',
  'vue.js': 'vue',
  ts: 'typescript',
  py: 'python',
  mongo: 'mongodb',
  postgres: 'postgresql',
  ml: 'machine learning',
  ai: 'artificial intelligence',
  nlp: 'natural language processing',
  k8s: 'kubernetes',
  'rest api': 'rest',
  restful: 'rest',
  'c sharp': 'c#',
  tailwindcss: 'tailwind css',
};

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'will', 'can', 'ability', 'experience', 'using', 'work',
  'team', 'strong', 'good', 'knowledge', 'skills', 'required', 'preferred',
  'candidate', 'role', 'job', 'responsibilities', 'requirements', 'years',
]);

function normalizeSkill(skill) {
  const s = String(skill || '').trim().toLowerCase();
  return SKILL_SYNONYMS[s] || s;
}

function tokenize(text) {
  const tokenizer = new natural.WordTokenizer();
  const tokens = tokenizer.tokenize(String(text || '').toLowerCase());
  return tokens.filter((t) => t.length > 2 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));
}

function computeCosineSimilarity(textA, textB) {
  const tokensA = tokenize(textA);
  const tokensB = tokenize(textB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const tfidf = new natural.TfIdf();
  tfidf.addDocument(tokensA);
  tfidf.addDocument(tokensB);

  const terms = new Set([...tokensA, ...tokensB]);
  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (const term of terms) {
    const a = tfidf.tfidf(term, 0);
    const b = tfidf.tfidf(term, 1);
    dot += a * b;
    magA += a * a;
    magB += b * b;
  }

  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

/**
 * Explainable local NLP matcher comparing resume text + parsed attributes against a job posting.
 */
function matchResumeWithJob({ resumeText, parsedResume, job }) {
  const candidateSkillsRaw = Array.isArray(parsedResume?.skills) ? parsedResume.skills : [];
  const candidateSkillsNorm = new Set(candidateSkillsRaw.map(normalizeSkill));
  const fullTextLower = String(resumeText || '').toLowerCase();

  const hasSkill = (reqSkill) => {
    const norm = normalizeSkill(reqSkill);
    if (candidateSkillsNorm.has(norm)) return true;
    const rawLower = String(reqSkill).trim().toLowerCase();
    return fullTextLower.includes(rawLower) || fullTextLower.includes(norm);
  };

  // 1. Required skills (50%)
  const requiredSkills = Array.isArray(job.requiredSkills) ? job.requiredSkills : [];
  const matchedSkills = [];
  const missingSkills = [];

  for (const skill of requiredSkills) {
    if (hasSkill(skill)) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  const requiredSkillScore =
    requiredSkills.length > 0 ? (matchedSkills.length / requiredSkills.length) * 100 : 100;

  // 2. Semantic / JD keyword similarity (25%)
  const jobFullText = [
    job.title,
    job.description,
    requiredSkills.join(' '),
    (job.preferredSkills || []).join(' '),
    job.educationRequirement || '',
  ].join(' ');
  const resumeFullText = [
    resumeText || '',
    candidateSkillsRaw.join(' '),
    (parsedResume?.projects || []).join(' '),
    (parsedResume?.experience || []).join(' '),
  ].join(' ');

  const rawCosine = computeCosineSimilarity(resumeFullText, jobFullText);
  // Scale cosine similarity into an intuitive 0-100 range (typical overlap between JD & matching resume is 0.15 - 0.55)
  const jdSimilarityScore = Math.min(100, Math.round(rawCosine * 210));

  // 3. Experience alignment (15%)
  const minExp = Number(job.minimumExperience) || 0;
  const candExp = Number(parsedResume?.estimatedYearsExperience) || 0;
  let experienceScore = 100;
  const weakCriteria = [];

  if (minExp > 0) {
    if (candExp >= minExp) {
      experienceScore = 100;
    } else if (candExp > 0) {
      experienceScore = Math.round((candExp / minExp) * 100);
      weakCriteria.push(
        `Experience (${candExp} yrs) is below minimum requirement (${minExp} yrs)`
      );
    } else {
      experienceScore = 25;
      weakCriteria.push(`Minimum ${minExp} yrs experience required; not clearly detected`);
    }
  }

  // 4. Preferred skills & qualifications bonus (10%)
  const preferredSkills = Array.isArray(job.preferredSkills) ? job.preferredSkills : [];
  const matchedPreferred = preferredSkills.filter((s) => hasSkill(s));
  const hasEdu = Array.isArray(parsedResume?.education) && parsedResume.education.length > 0;
  const hasCertOrProj =
    (parsedResume?.projects?.length || 0) + (parsedResume?.certifications?.length || 0) > 0;

  let qualificationScore = 60;
  if (preferredSkills.length > 0) {
    qualificationScore = Math.round((matchedPreferred.length / preferredSkills.length) * 70);
    if (hasEdu) qualificationScore += 15;
    if (hasCertOrProj) qualificationScore += 15;
  } else {
    qualificationScore = (hasEdu ? 75 : 45) + (hasCertOrProj ? 25 : 0);
  }
  qualificationScore = Math.min(100, qualificationScore);

  if (missingSkills.length > 0) {
    weakCriteria.unshift(`Missing required skills: ${missingSkills.join(', ')}`);
  }

  const finalScore = Math.round(
    requiredSkillScore * 0.5 +
      jdSimilarityScore * 0.25 +
      experienceScore * 0.15 +
      qualificationScore * 0.1
  );

  const matchingFactors = [
    {
      factor: 'Required Skills Coverage',
      weight: 50,
      score: Math.round(requiredSkillScore),
      detail: `${matchedSkills.length} of ${requiredSkills.length} required skills matched`,
    },
    {
      factor: 'Job Description NLP Similarity',
      weight: 25,
      score: Math.round(jdSimilarityScore),
      detail: `TF-IDF cosine relevance score against job description and role terminology`,
    },
    {
      factor: 'Experience Alignment',
      weight: 15,
      score: Math.round(experienceScore),
      detail:
        minExp > 0
          ? `Detected ${candExp} yrs vs ${minExp} yrs required`
          : `No minimum experience threshold required (${candExp} yrs detected)`,
    },
    {
      factor: 'Preferred Skills & Qualifications',
      weight: 10,
      score: Math.round(qualificationScore),
      detail: `${matchedPreferred.length} preferred skills matched; education/projects ${
        hasEdu || hasCertOrProj ? 'present' : 'limited'
      }`,
    },
  ];

  const explanation = [
    `Overall advisory match score: ${finalScore}/100.`,
    matchedSkills.length
      ? `Matched skills: ${matchedSkills.join(', ')}.`
      : 'No required skills directly matched.',
    missingSkills.length
      ? `Missing skills: ${missingSkills.join(', ')}.`
      : 'All required skills satisfied.',
  ].join(' ');

  return {
    score: Math.max(0, Math.min(100, finalScore)),
    matchedSkills: Array.from(new Set([...matchedSkills, ...matchedPreferred])),
    missingSkills,
    weakCriteria,
    matchingFactors,
    explanation,
  };
}

module.exports = {
  matchResumeWithJob,
  normalizeSkill,
};
