import { DISMISSAL_TYPES, EXTRA_TYPES } from '../services/cricketScoringService.js';

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

/**
 * Weighted realistic T20 ball outcome generator covering:
 * - Normal deliveries: 0, 1, 2, 3, 4, 6
 * - Wickets: BOWLED, CAUGHT, LBW, RUN_OUT, STUMPED
 * - Extras: WIDE, NO_BALL, BYE, LEG_BYE
 */
export function generateRandomDelivery() {
  const roll = Math.random();

  if (roll < 0.28) return { batterRuns: 0, extras: 0, extraType: EXTRA_TYPES.NONE, wicket: false };
  if (roll < 0.56) return { batterRuns: 1, extras: 0, extraType: EXTRA_TYPES.NONE, wicket: false };
  if (roll < 0.68) return { batterRuns: 2, extras: 0, extraType: EXTRA_TYPES.NONE, wicket: false };
  if (roll < 0.71) return { batterRuns: 3, extras: 0, extraType: EXTRA_TYPES.NONE, wicket: false };
  if (roll < 0.82) return { batterRuns: 4, extras: 0, extraType: EXTRA_TYPES.NONE, wicket: false };
  if (roll < 0.88) return { batterRuns: 6, extras: 0, extraType: EXTRA_TYPES.NONE, wicket: false };
  if (roll < 0.93) {
    return {
      batterRuns: 0,
      extras: 0,
      extraType: EXTRA_TYPES.NONE,
      wicket: true,
      dismissalType: DISMISSAL_TYPES[randomInt(DISMISSAL_TYPES.length)],
    };
  }
  if (roll < 0.955) {
    return { batterRuns: 0, extras: 1, extraType: EXTRA_TYPES.WIDE, wicket: false };
  }
  if (roll < 0.975) {
    const batOnNoBall = Math.random() < 0.4 ? 1 : 0;
    return { batterRuns: batOnNoBall, extras: 1, extraType: EXTRA_TYPES.NO_BALL, wicket: false };
  }
  if (roll < 0.988) {
    return { batterRuns: 0, extras: 1, extraType: EXTRA_TYPES.BYE, wicket: false };
  }
  return { batterRuns: 0, extras: 1, extraType: EXTRA_TYPES.LEG_BYE, wicket: false };
}
