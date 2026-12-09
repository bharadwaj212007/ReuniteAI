const mongoose = require('mongoose');

const matchSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    lostItemId: { type: String, required: true, index: true },
    foundItemId: { type: String, required: true, index: true },
    lostUserId: { type: String, required: true, index: true },
    foundUserId: { type: String, required: true, index: true },
    totalScore: { type: Number, required: true },
    tier: {
      type: String,
      enum: ['Strong potential match', 'Possible match', 'Weak match'],
      required: true,
    },
    breakdown: {
      imageScore: Number,
      descriptionScore: Number,
      locationScore: Number,
      timeScore: Number,
    },
    explanation: [{ type: String }],
    distanceMeters: Number,
    distanceKm: Number,
    timeDiffHours: Number,
    locationSimilarity100: Number,
    timeSimilarity100: Number,
    locationStatus: String,
    timeStatus: String,
    status: {
      type: String,
      enum: [
        'Match Found',
        'Verification Pending',
        'Verification Approved',
        'Handover Scheduled',
        'Successfully Recovered',
        'Closed',
        'Rejected',
      ],
      default: 'Match Found',
      index: true,
    },
    verificationId: { type: String, default: null, index: true },
    recovery: {
      meetingLocation: { type: String, default: '' },
      meetingTime: { type: String, default: '' },
      notes: { type: String, default: '' },
      ownerConfirmed: { type: Boolean, default: false },
      finderConfirmed: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

matchSchema.index({ lostItemId: 1, foundItemId: 1 }, { unique: true });
matchSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Match', matchSchema);
