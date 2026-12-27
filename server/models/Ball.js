import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      index: true,
    },
    cycleId: {
      type: String,
      required: true,
      index: true,
    },
    innings: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    seq: {
      type: Number,
      required: true,
      validate: {
        validator: Number.isInteger,
        message: 'seq must be an integer',
      },
    },
    over: {
      type: Number,
      required: true,
      min: 0,
    },
    ballInOver: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
    },
    batsman: {
      type: String,
      required: true,
    },
    bowler: {
      type: String,
      required: true,
    },
    batterRuns: {
      type: Number,
      default: 0,
      min: 0,
      max: 6,
    },
    extras: {
      type: Number,
      default: 0,
      min: 0,
    },
    extraType: {
      type: String,
      enum: ['NONE', 'WIDE', 'NO_BALL', 'BYE', 'LEG_BYE'],
      default: 'NONE',
    },
    totalRuns: {
      type: Number,
      required: true,
      min: 0,
    },
    wicket: {
      type: Boolean,
      default: false,
    },
    dismissalType: {
      type: String,
      enum: ['BOWLED', 'CAUGHT', 'LBW', 'RUN_OUT', 'STUMPED', null],
      default: null,
    },
    isLegal: {
      type: Boolean,
      required: true,
      default: true,
    },
    commentary: {
      type: String,
      default: null,
    },
    commentaryStatus: {
      type: String,
      enum: ['NONE', 'PENDING', 'GENERATED', 'UNAVAILABLE', 'FAILED'],
      default: 'NONE',
    },
    commentaryGeneratedAt: {
      type: Date,
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

// Strictly unique increasing sequence per match
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, cycleId: 1, innings: 1, over: 1 });
ballSchema.index({ matchId: 1, timestamp: -1 });

export const Ball = mongoose.model('Ball', ballSchema);
