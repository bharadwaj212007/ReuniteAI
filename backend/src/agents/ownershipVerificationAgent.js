const {
  compareVerificationAnswer,
  hashVerificationAnswer,
  normalizeAnswer,
} = require('../utils/authUtils');

const MAX_PRIVATE_QUESTIONS = 5;
const MAX_VERIFICATION_ATTEMPTS = 3;

function tokenOverlapRatio(a, b) {
  const wordsA = new Set(normalizeAnswer(a).split(' ').filter(Boolean));
  const wordsB = new Set(normalizeAnswer(b).split(' ').filter(Boolean));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let hits = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) hits += 1;
  }
  return hits / Math.max(wordsA.size, wordsB.size);
}

/**
 * Validate and hash up to 5 private ownership questions from a lost item report.
 * Never logs or returns plaintext answers.
 */
function buildHashedVerificationQuestions(rawQuestions = []) {
  if (!Array.isArray(rawQuestions)) {
    const err = new Error('verificationQuestions must be an array.');
    err.statusCode = 400;
    throw err;
  }

  const nonEmpty = rawQuestions.filter(
    (q) => q && String(q.question || '').trim() && String(q.answer || '').trim()
  );

  if (nonEmpty.length > MAX_PRIVATE_QUESTIONS) {
    const err = new Error(`You can add at most ${MAX_PRIVATE_QUESTIONS} private verification questions.`);
    err.statusCode = 400;
    throw err;
  }

  return nonEmpty.map((q) => ({
    question: String(q.question).trim().slice(0, 240),
    answerHash: hashVerificationAnswer(String(q.answer)),
  }));
}

/**
 * Return ONLY public question prompts (never answerHash or expected answers).
 */
function getPublicVerificationQuestions(lostItem) {
  if (!lostItem || !Array.isArray(lostItem.verificationQuestions)) {
    return [];
  }
  return lostItem.verificationQuestions.map((q) => q.question);
}

/**
 * Secure server-side evaluation of claimant answers.
 * Never logs plaintext answers and never auto-approves ownership without owner/admin review.
 */
function evaluateVerificationSubmission({ lostItem, submittedAnswers = [], claimantNote = '' }) {
  const storedQuestions = Array.isArray(lostItem?.verificationQuestions)
    ? lostItem.verificationQuestions
    : [];

  if (!Array.isArray(submittedAnswers)) {
    const err = new Error('Submitted answers must be an array.');
    err.statusCode = 400;
    throw err;
  }

  if (storedQuestions.length === 0) {
    return {
      status: 'pending',
      scorePercent: 0,
      similarityRatio: 0,
      matchedCount: 0,
      totalQuestions: 0,
      questionResults: [],
      reviewNote:
        'No private verification questions were set by the owner. Pending manual owner/admin review.',
    };
  }

  let exactMatches = 0;
  const questionResults = storedQuestions.map((stored, idx) => {
    const submitted = typeof submittedAnswers[idx] === 'string' ? submittedAnswers[idx] : '';
    const matched = Boolean(
      stored.answerHash && submitted.trim() && compareVerificationAnswer(submitted, stored.answerHash)
    );
    if (matched) exactMatches += 1;
    return {
      question: stored.question,
      matched,
    };
  });

  const ratio = Math.round((exactMatches / storedQuestions.length) * 100) / 100;
  const scorePercent = Math.round(ratio * 100);

  // All answers correct -> eligible for owner/admin review (never auto-approved)
  if (exactMatches === storedQuestions.length) {
    return {
      status: 'passed_review_required',
      scorePercent,
      similarityRatio: ratio,
      matchedCount: exactMatches,
      totalQuestions: storedQuestions.length,
      questionResults,
      reviewNote:
        'All private verification questions matched securely on the server. Eligible for owner/admin approval before handover.',
    };
  }

  // Partial / most answers correct -> manual review required
  if (exactMatches > 0 || (claimantNote && String(claimantNote).trim().length >= 15)) {
    return {
      status: 'pending',
      scorePercent,
      similarityRatio: ratio,
      matchedCount: exactMatches,
      totalQuestions: storedQuestions.length,
      questionResults,
      reviewNote: `Partial verification (${exactMatches}/${storedQuestions.length} correct). Manual review by the owner or admin is required.`,
    };
  }

  // Few / zero answers correct -> unsuccessful
  return {
    status: 'failed',
    scorePercent: 0,
    similarityRatio: 0,
    matchedCount: 0,
    totalQuestions: storedQuestions.length,
    questionResults,
    reviewNote: 'Submitted answers did not match the owner’s private verification records.',
  };
}

module.exports = {
  MAX_PRIVATE_QUESTIONS,
  MAX_VERIFICATION_ATTEMPTS,
  buildHashedVerificationQuestions,
  getPublicVerificationQuestions,
  evaluateVerificationSubmission,
  tokenOverlapRatio,
};
