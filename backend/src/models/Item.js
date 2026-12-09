const mongoose = require('mongoose');

const verificationQuestionSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    answerHash: { type: String, required: true },
  },
  { _id: false }
);

const itemFields = {
  id: { type: String, required: true, unique: true, index: true },
  type: { type: String, enum: ['lost', 'found'], index: true },
  userId: { type: String, required: true, index: true },
  reporterName: { type: String, required: true },
  title: { type: String, required: true, trim: true },
  category: { type: String, required: true, index: true },
  description: { type: String, required: true },
  imageUrl: { type: String, default: '' },
  dateTime: { type: Date, required: true, index: true },
  location: {
    address: { type: String, required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  distinctiveFeatures: [{ type: String }],
  color: { type: String, default: 'Unknown' },
  brand: { type: String, default: 'Unknown' },
  contactPreference: { type: String, default: 'In-app messaging' },
  verificationQuestions: [verificationQuestionSchema],
  aiImageAnalysis: { type: mongoose.Schema.Types.Mixed, default: null },
  aiDescriptionAnalysis: { type: mongoose.Schema.Types.Mixed, default: null },
  status: {
    type: String,
    enum: ['open', 'matched', 'verification_pending', 'recovered', 'closed', 'flagged'],
    default: 'open',
    index: true,
  },
  flaggedReason: { type: String, default: '' },
};

const lostItemSchema = new mongoose.Schema(itemFields, { timestamps: true });
lostItemSchema.index({ createdAt: -1 });

const foundItemSchema = new mongoose.Schema(itemFields, { timestamps: true });
foundItemSchema.index({ createdAt: -1 });

module.exports = {
  LostItem: mongoose.model('LostItem', lostItemSchema),
  FoundItem: mongoose.model('FoundItem', foundItemSchema),
};
