const fs = require('fs');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

const KNOWN_SKILLS = [
  'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'Go', 'Rust', 'Ruby', 'PHP',
  'React', 'React.js', 'Next.js', 'Vue.js', 'Angular', 'HTML', 'CSS', 'Tailwind CSS',
  'Node.js', 'Express.js', 'NestJS', 'Django', 'Flask', 'FastAPI', 'Spring Boot',
  'MongoDB', 'Mongoose', 'PostgreSQL', 'MySQL', 'SQLite', 'Redis', 'Elasticsearch',
  'GraphQL', 'REST API', 'Microservices', 'WebSockets',
  'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'CI/CD', 'Git', 'GitHub Actions', 'Linux',
  'Machine Learning', 'Deep Learning', 'NLP', 'Natural Language Processing', 'TensorFlow',
  'PyTorch', 'Scikit-learn', 'Pandas', 'NumPy', 'LangChain', 'LLM', 'Data Analysis',
  'SQL', 'NoSQL', 'Jest', 'Mocha', 'Cypress', 'Playwright', 'Testing',
  'Agile', 'Scrum', 'System Design', 'Data Structures', 'Algorithms', 'OOP',
  'Figma', 'Power BI', 'Tableau', 'Excel', 'Communication', 'Leadership',
];

const SECTION_HEADERS = {
  skills: /^(technical\s+skills|skills|core\s+competencies|technologies|tech\s+stack)\b/i,
  education: /^(education|academic\s+background|qualifications|academics)\b/i,
  experience: /^(experience|work\s+experience|professional\s+experience|employment|internships?)\b/i,
  projects: /^(projects|key\s+projects|academic\s+projects|personal\s+projects)\b/i,
  certifications: /^(certifications?|licenses?|achievements?|awards?)\b/i,
  summary: /^(summary|profile|objective|about\s+me)\b/i,
};

function detectSectionHeader(line) {
  const cleaned = line.replace(/[:\-–—]/g, '').trim();
  if (!cleaned || cleaned.length > 48) return null;
  for (const [section, regex] of Object.entries(SECTION_HEADERS)) {
    if (regex.test(cleaned)) return section;
  }
  return null;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractSkills(text, skillLines) {
  const found = new Set();
  const lowerText = text.toLowerCase();

  for (const skill of KNOWN_SKILLS) {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(skill.toLowerCase())}([^a-z0-9]|$)`, 'i');
    if (pattern.test(lowerText)) {
      found.add(skill);
    }
  }

  for (const line of skillLines) {
    const tokens = line
      .replace(/^skills?\s*:?/i, '')
      .split(/[,|•;/]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 && t.length <= 36);
    for (const token of tokens) {
      if (!/^(and|or|with|using|including)$/i.test(token)) {
        found.add(token);
      }
    }
  }

  return Array.from(found).slice(0, 40);
}

function estimateYearsOfExperience(text, experienceLines) {
  const explicitMatches = [...text.matchAll(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp)/gi)];
  let maxYears = 0;
  for (const match of explicitMatches) {
    const val = parseFloat(match[1]);
    if (!Number.isNaN(val) && val <= 45) {
      maxYears = Math.max(maxYears, val);
    }
  }
  if (maxYears > 0) return Math.round(maxYears * 10) / 10;

  // Fallback: inspect year ranges in experience section (e.g. 2021 - 2024 or 2022 - Present)
  const expText = experienceLines.join('\n') || text;
  const currentYear = new Date().getFullYear();
  const rangeRegex = /\b(20\d{2}|19\d{2})\s*[-–to]+\s*(20\d{2}|19\d{2}|present|current)\b/gi;
  let totalSpan = 0;
  let count = 0;
  for (const m of expText.matchAll(rangeRegex)) {
    const start = parseInt(m[1], 10);
    const endRaw = m[2].toLowerCase();
    const end = endRaw === 'present' || endRaw === 'current' ? currentYear : parseInt(endRaw, 10);
    if (end >= start && end - start <= 25) {
      totalSpan += Math.max(0.5, end - start);
      count += 1;
    }
  }
  if (count > 0) {
    return Math.min(35, Math.round(totalSpan * 10) / 10);
  }
  return 0;
}

function parseResumeText(rawText) {
  const normalized = (rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .trim();

  const lines = normalized
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const emailMatch = normalized.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = normalized.match(/(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3,5}\)?[-.\s]?)?\d{3,5}[-.\s]?\d{4}/);

  // Extract candidate name from first non-contact line
  let name = '';
  for (const line of lines.slice(0, 5)) {
    if (
      !line.includes('@') &&
      !/\d{5,}/.test(line) &&
      !/^resume$|^curriculum vitae$|^cv$/i.test(line) &&
      line.split(' ').length <= 5 &&
      line.length >= 2 &&
      line.length <= 60
    ) {
      name = line;
      break;
    }
  }

  const sections = {
    skills: [],
    education: [],
    experience: [],
    projects: [],
    certifications: [],
    summary: [],
  };

  let currentSection = null;
  for (const line of lines) {
    const header = detectSectionHeader(line);
    if (header) {
      currentSection = header;
      continue;
    }
    if (currentSection && sections[currentSection]) {
      sections[currentSection].push(line);
    }
  }

  // Education fallback keywords if no explicit Education section header was matched
  if (sections.education.length === 0) {
    sections.education = lines
      .filter((l) => /\b(b\.?tech|b\.?e\.?|b\.?sc|m\.?tech|m\.?sc|mca|bca|mba|bachelor|master|ph\.?d|university|college|institute)\b/i.test(l))
      .slice(0, 5);
  }

  const skills = extractSkills(normalized, sections.skills);
  const estimatedYearsExperience = estimateYearsOfExperience(normalized, sections.experience);

  return {
    name,
    email: emailMatch ? emailMatch[0].toLowerCase() : '',
    phone: phoneMatch ? phoneMatch[0].trim() : '',
    skills,
    education: sections.education.slice(0, 8),
    experience: sections.experience.slice(0, 12),
    estimatedYearsExperience,
    projects: sections.projects.slice(0, 8),
    certifications: sections.certifications.slice(0, 8),
    summary: sections.summary.slice(0, 3).join(' ').slice(0, 400),
  };
}

/**
 * Extract raw text from PDF or DOCX and parse structured attributes.
 * Per FR-RES-06: If parsing fails or text is unreadable, mark as RequiresReview without fabricating a profile.
 */
async function extractAndParseResume(filePath, extension) {
  try {
    const buffer = fs.readFileSync(filePath);
    let extractedText = '';

    if (extension === 'pdf') {
      // Copy into a standalone Uint8Array so pdf.js does not read past byteLength in Node's pooled Buffer slab
      const pdfData = await pdfParse(Uint8Array.from(buffer));
      extractedText = (pdfData && pdfData.text) || '';
    } else if (extension === 'docx') {
      const result = await mammoth.extractRawText({ buffer });
      extractedText = (result && result.value) || '';
    } else {
      return {
        parseStatus: 'RequiresReview',
        parseError: `Unsupported file extension: ${extension}`,
        extractedText: '',
        parsedData: null,
      };
    }

    const compactText = extractedText.replace(/\s+/g, '');
    if (compactText.length < 20) {
      return {
        parseStatus: 'RequiresReview',
        parseError:
          'Unable to extract sufficient machine-readable text from this resume (file may be scanned image-only, empty, or corrupted).',
        extractedText: extractedText.trim(),
        parsedData: null,
      };
    }

    const parsedData = parseResumeText(extractedText);
    return {
      parseStatus: 'Parsed',
      parseError: null,
      extractedText: extractedText.trim(),
      parsedData,
    };
  } catch (err) {
    return {
      parseStatus: 'RequiresReview',
      parseError: `Resume parsing failed: ${err.message}`,
      extractedText: '',
      parsedData: null,
    };
  }
}

module.exports = {
  extractAndParseResume,
  parseResumeText,
};
