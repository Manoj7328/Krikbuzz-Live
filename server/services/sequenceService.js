import { Counter } from '../models/Counter.js';
import { Ball } from '../models/Ball.js';

function getCounterKey(matchId) {
  return `ball_seq:${matchId}`;
}

/**
 * Ensures the persistent atomic counter is at least as high as
 * the largest seq already stored in the balls collection.
 * Safe to call on every server startup.
 */
export async function ensureSeqFloor(matchId) {
  const latestBall = await Ball.findOne({ matchId })
    .sort({ seq: -1 })
    .select('seq')
    .lean();

  const floor = latestBall?.seq || 0;

  await Counter.findByIdAndUpdate(
    getCounterKey(matchId),
    { $max: { value: floor } },
    { upsert: true, new: true }
  );

  return floor;
}

/**
 * Atomically allocates the next strictly increasing integer seq.
 * Never derives sequence numbers from document count.
 */
export async function getNextSeq(matchId) {
  const counter = await Counter.findByIdAndUpdate(
    getCounterKey(matchId),
    { $inc: { value: 1 } },
    { upsert: true, new: true }
  );

  return counter.value;
}
