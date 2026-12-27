import mongoose from 'mongoose';

const playerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    role: { type: String, default: 'ALL_ROUNDER' },
  },
  { _id: false }
);

const teamSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    players: { type: [playerSchema], default: [] },
    bowlers: { type: [String], default: [] },
  },
  { _id: false }
);

const inningsSummarySchema = new mongoose.Schema(
  {
    team: { type: String, required: true },
    runs: { type: Number, required: true },
    wickets: { type: Number, required: true },
    legalBalls: { type: Number, required: true },
    overs: { type: String, required: true },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      default: 'demo',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    teams: {
      teamA: { type: teamSchema, required: true },
      teamB: { type: teamSchema, required: true },
    },
    matchType: {
      type: String,
      default: 'T20',
    },
    oversPerInnings: {
      type: Number,
      default: 20,
      min: 1,
      max: 20,
    },
    status: {
      type: String,
      enum: ['LIVE', 'PAUSED'],
      default: 'LIVE',
    },
    cycleId: {
      type: String,
      required: true,
      default: 'demo-cycle-1',
    },
    cycleNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    currentInnings: {
      type: Number,
      enum: [1, 2],
      default: 1,
    },
    battingTeam: {
      type: String,
      required: true,
    },
    bowlingTeam: {
      type: String,
      required: true,
    },
    score: {
      type: Number,
      default: 0,
      min: 0,
    },
    wickets: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    legalBalls: {
      type: Number,
      default: 0,
      min: 0,
    },
    overs: {
      type: String,
      default: '0.0',
    },
    runRate: {
      type: Number,
      default: 0,
    },
    striker: {
      type: String,
      default: '',
    },
    nonStriker: {
      type: String,
      default: '',
    },
    bowler: {
      type: String,
      default: '',
    },
    nextBatterIndex: {
      type: Number,
      default: 2,
    },
    currentOver: {
      type: Number,
      default: 0,
      min: 0,
    },
    ballInOver: {
      type: Number,
      default: 0,
      min: 0,
      max: 6,
    },
    previousInningsScore: {
      type: inningsSummarySchema,
      default: null,
    },
    targetScore: {
      type: Number,
      default: null,
    },
    lastSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastResult: {
      winner: { type: String, default: null },
      summary: { type: String, default: null },
      completedCycleId: { type: String, default: null },
      completedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
  }
);

matchSchema.index({ status: 1, updatedAt: -1 });

export const Match = mongoose.model('Match', matchSchema);
