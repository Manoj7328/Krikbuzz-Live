import mongoose from 'mongoose';

export const PREDICTION_TYPES = Object.freeze({
  MATCH_WINNER: 'MATCH_WINNER',
  FIRST_INNINGS_WINNER: 'FIRST_INNINGS_WINNER',
  TOTAL_RUNS_RANGE: 'TOTAL_RUNS_RANGE',
  TOTAL_WICKETS_RANGE: 'TOTAL_WICKETS_RANGE',
});

export const PREDICTION_STATUS = Object.freeze({
  OPEN: 'OPEN',
  LOCKED: 'LOCKED',
  EVALUATED: 'EVALUATED',
});

const predictionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    matchId: {
      type: String,
      required: true,
      default: 'demo',
      trim: true,
    },
    cycleId: {
      type: String,
      required: true,
      trim: true,
    },
    predictionType: {
      type: String,
      enum: Object.values(PREDICTION_TYPES),
      required: true,
    },
    predictionValue: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    pointsAwarded: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: Object.values(PREDICTION_STATUS),
      default: PREDICTION_STATUS.OPEN,
    },
    isCorrect: {
      type: Boolean,
      default: null,
    },
    actualResult: {
      type: String,
      default: null,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
    evaluatedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate predictions for the same user, match, cycle, and prediction type
predictionSchema.index(
  { userId: 1, matchId: 1, cycleId: 1, predictionType: 1 },
  { unique: true }
);
// Fast server-side locking and evaluation lookups
predictionSchema.index({ matchId: 1, cycleId: 1, predictionType: 1, status: 1 });
predictionSchema.index({ userId: 1, createdAt: -1 });
predictionSchema.index({ status: 1, userId: 1 });

export const Prediction = mongoose.model('Prediction', predictionSchema);
