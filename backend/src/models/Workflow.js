const mongoose = require('mongoose');

const verificationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    matchId: { type: String, required: true, index: true },
    claimantUserId: { type: String, required: true, index: true },
    claimantName: { type: String, default: '' },
    ownerUserId: { type: String, required: true, index: true },
    questions: [{ type: String }],
    submittedAt: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: [
        'pending',
        'passed_review_required',
        'needs_manual_review',
        'failed',
        'approved',
        'rejected',
      ],
      default: 'pending',
      index: true,
    },
    attemptCount: { type: Number, default: 1 },
    scorePercent: { type: Number, default: 0 },
    similarityRatio: { type: Number, default: 0 },
    matchedCount: { type: Number, default: 0 },
    totalQuestions: { type: Number, default: 0 },
    questionResults: [
      {
        question: String,
        matched: Boolean,
      },
    ],
    claimantNote: { type: String, default: '' },
    reviewNote: { type: String, default: '' },
  },
  { timestamps: true }
);
verificationSchema.index({ matchId: 1, claimantUserId: 1 });

const notificationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    matchId: { type: String, default: null, index: true },
    read: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);
notificationSchema.index({ userId: 1, createdAt: -1 });

const agentLogSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    agentName: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ['idle', 'running', 'success', 'fallback', 'skipped', 'error'],
      required: true,
    },
    mode: { type: String, enum: ['gemini', 'fallback', 'deterministic'], default: 'deterministic' },
    taskPerformed: { type: String, required: true },
    executionResult: { type: String, required: true },
    durationMs: { type: Number, default: 0 },
    error: { type: String, default: null },
  },
  { timestamps: true }
);
agentLogSchema.index({ createdAt: -1 });

module.exports = {
  Verification: mongoose.model('Verification', verificationSchema),
  Notification: mongoose.model('Notification', notificationSchema),
  AgentLog: mongoose.model('AgentLog', agentLogSchema),
};
