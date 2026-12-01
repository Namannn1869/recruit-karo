const env = require('../config/env');
const { getGlobalConfig } = require('../services/configService');
const { matchResumeWithJob } = require('./localNlpMatcher');
const { AppError } = require('../utils/errors');

/**
 * Modular AI Client abstraction.
 * Allows swapping between the built-in NLP matcher and an external AI/NLP microservice
 * without modifying the rest of the MERN application (SRS Section 2.5 & Architecture Diagram).
 */
async function evaluateCandidateMatch({ resumeText, parsedResume, job }) {
  const start = Date.now();
  const config = await getGlobalConfig();
  const mode = config.aiMode || env.aiMode || 'local-nlp';

  if (mode === 'external-http') {
    if (!env.aiServiceUrl) {
      throw new AppError(
        'External AI service mode is active, but AI_SERVICE_URL is not configured.',
        503,
        'AI_SERVICE_UNAVAILABLE'
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.aiTimeoutMs);
    try {
      const response = await fetch(env.aiServiceUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(env.aiServiceApiKey ? { Authorization: `Bearer ${env.aiServiceApiKey}` } : {}),
        },
        body: JSON.stringify({
          resumeText,
          parsedResume,
          job: {
            title: job.title,
            description: job.description,
            requiredSkills: job.requiredSkills,
            preferredSkills: job.preferredSkills,
            minimumExperience: job.minimumExperience,
            educationRequirement: job.educationRequirement,
          },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new AppError(
          `External AI service responded with HTTP ${response.status}.`,
          502,
          'AI_SERVICE_ERROR'
        );
      }

      const data = await response.json();
      return {
        score: Math.max(0, Math.min(100, Math.round(Number(data.score) || 0))),
        matchedSkills: data.matchedSkills || [],
        missingSkills: data.missingSkills || [],
        weakCriteria: data.weakCriteria || [],
        matchingFactors: data.matchingFactors || [],
        explanation: data.explanation || '',
        modelVersion: data.modelVersion || 'external-ai-service',
        aiMode: 'external-http',
        processingMs: Date.now() - start,
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        `AI screening service could not be reached (${err.message}). Existing candidate and job records were preserved.`,
        503,
        'AI_SERVICE_UNAVAILABLE'
      );
    } finally {
      clearTimeout(timer);
    }
  }

  // Default: local-nlp
  const result = matchResumeWithJob({ resumeText, parsedResume, job });
  return {
    ...result,
    modelVersion: config.aiModelVersion || env.aiModelVersion || 'local-nlp-hybrid-v1.0',
    aiMode: 'local-nlp',
    processingMs: Date.now() - start,
  };
}

module.exports = { evaluateCandidateMatch };
