export const EXTRA_TYPES = Object.freeze({
  NONE: 'NONE',
  WIDE: 'WIDE',
  NO_BALL: 'NO_BALL',
  BYE: 'BYE',
  LEG_BYE: 'LEG_BYE',
});

export const DISMISSAL_TYPES = Object.freeze([
  'BOWLED',
  'CAUGHT',
  'LBW',
  'RUN_OUT',
  'STUMPED',
]);

export const MAX_WICKETS = 10;

export function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInCurrentOver = safeBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

export function calculateRunRate(totalRuns, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number((totalRuns / (legalBalls / 6)).toFixed(2));
}

export function getTeamByName(teams, name) {
  if (teams.teamA.name === name) return teams.teamA;
  return teams.teamB;
}

export function pickNextBowler(bowlingTeam, currentBowler, overNumber) {
  const bowlers =
    bowlingTeam.bowlers && bowlingTeam.bowlers.length > 0
      ? bowlingTeam.bowlers
      : bowlingTeam.players.slice(-5).map((p) => p.name);

  if (bowlers.length === 1) return bowlers[0];

  const candidate = bowlers[overNumber % bowlers.length];
  if (candidate !== currentBowler) return candidate;
  return bowlers[(overNumber + 1) % bowlers.length];
}

export function createInitialCycleState(teams, cycleNumber, matchId = 'demo', oversPerInnings = 20) {
  // Odd cycles: Team A bats first; even cycles: Team B bats first
  const battingFirst = cycleNumber % 2 === 1 ? teams.teamA : teams.teamB;
  const bowlingFirst = cycleNumber % 2 === 1 ? teams.teamB : teams.teamA;

  return {
    matchId,
    title: `${teams.teamA.name} vs ${teams.teamB.name}`,
    teams,
    matchType: 'T20',
    oversPerInnings,
    status: 'LIVE',
    cycleId: `${matchId}-cycle-${cycleNumber}`,
    cycleNumber,
    currentInnings: 1,
    battingTeam: battingFirst.name,
    bowlingTeam: bowlingFirst.name,
    score: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    striker: battingFirst.players[0].name,
    nonStriker: battingFirst.players[1].name,
    bowler: pickNextBowler(bowlingFirst, '', 0),
    nextBatterIndex: 2,
    currentOver: 0,
    ballInOver: 0,
    previousInningsScore: null,
    targetScore: null,
  };
}

export function startSecondInnings(currentState, teams) {
  const previousInningsScore = {
    team: currentState.battingTeam,
    runs: currentState.score,
    wickets: currentState.wickets,
    legalBalls: currentState.legalBalls,
    overs: formatOvers(currentState.legalBalls),
  };

  const newBattingTeam = getTeamByName(teams, currentState.bowlingTeam);
  const newBowlingTeam = getTeamByName(teams, currentState.battingTeam);

  return {
    ...currentState,
    currentInnings: 2,
    battingTeam: newBattingTeam.name,
    bowlingTeam: newBowlingTeam.name,
    score: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    striker: newBattingTeam.players[0].name,
    nonStriker: newBattingTeam.players[1].name,
    bowler: pickNextBowler(newBowlingTeam, '', 0),
    nextBatterIndex: 2,
    currentOver: 0,
    ballInOver: 0,
    previousInningsScore,
    targetScore: previousInningsScore.runs + 1,
  };
}

/**
 * Pure, deterministic cricket delivery state transition.
 *
 * delivery shape:
 * {
 *   batterRuns?: number,
 *   extras?: number,
 *   extraType?: 'NONE' | 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE',
 *   wicket?: boolean,
 *   dismissalType?: 'BOWLED' | 'CAUGHT' | 'LBW' | 'RUN_OUT' | 'STUMPED' | null,
 * }
 */
export function applyDelivery(state, delivery) {
  const extraType = delivery.extraType || EXTRA_TYPES.NONE;
  const isIllegal = extraType === EXTRA_TYPES.WIDE || extraType === EXTRA_TYPES.NO_BALL;
  const isLegal = !isIllegal;

  let batterRuns = Math.max(0, Number(delivery.batterRuns) || 0);
  let extras = Math.max(0, Number(delivery.extras) || 0);

  if (extraType === EXTRA_TYPES.WIDE) {
    batterRuns = 0;
    if (extras < 1) extras = 1;
  } else if (extraType === EXTRA_TYPES.NO_BALL) {
    if (extras < 1) extras = 1;
  } else if (extraType === EXTRA_TYPES.BYE || extraType === EXTRA_TYPES.LEG_BYE) {
    batterRuns = 0;
    if (extras < 1) extras = 1;
  }

  const totalRuns = batterRuns + extras;

  // Enforce innings wicket cap
  const canTakeWicket = state.wickets < MAX_WICKETS;
  const isWicket = Boolean(delivery.wicket) && canTakeWicket && extraType !== EXTRA_TYPES.WIDE;
  const dismissalType = isWicket ? delivery.dismissalType || 'BOWLED' : null;

  const over = Math.floor(state.legalBalls / 6);
  const currentBallInOver = state.legalBalls % 6;

  const nextLegalBalls = isLegal ? state.legalBalls + 1 : state.legalBalls;
  const recordedBallInOver = isLegal ? currentBallInOver + 1 : currentBallInOver;

  const nextScore = state.score + totalRuns;
  const nextWickets = isWicket ? state.wickets + 1 : state.wickets;

  const batsman = state.striker;
  const bowler = state.bowler;

  const battingTeamObj = getTeamByName(state.teams, state.battingTeam);
  const bowlingTeamObj = getTeamByName(state.teams, state.bowlingTeam);

  let nextStriker = state.striker;
  let nextNonStriker = state.nonStriker;
  let nextBatterIndex = state.nextBatterIndex;

  if (isWicket && nextWickets < MAX_WICKETS) {
    const incoming = battingTeamObj.players[nextBatterIndex];
    nextStriker = incoming ? incoming.name : `Batter ${nextBatterIndex + 1}`;
    nextBatterIndex += 1;
  }

  // Completed runs that rotate strike:
  // - Normal / no-ball: batterRuns
  // - Bye / leg-bye: extras
  // - Wide: extra runs beyond the 1 penalty wide run
  let completedRuns = 0;
  if (extraType === EXTRA_TYPES.NONE || extraType === EXTRA_TYPES.NO_BALL) {
    completedRuns = batterRuns;
  } else if (extraType === EXTRA_TYPES.BYE || extraType === EXTRA_TYPES.LEG_BYE) {
    completedRuns = extras;
  } else if (extraType === EXTRA_TYPES.WIDE) {
    completedRuns = Math.max(0, extras - 1);
  }

  if (completedRuns % 2 === 1) {
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
  }

  const overComplete = isLegal && nextLegalBalls % 6 === 0;
  let nextOver = Math.floor(nextLegalBalls / 6);
  let nextBallInOver = nextLegalBalls % 6;
  let nextBowler = state.bowler;

  if (overComplete) {
    // Rotate strike at end of every completed over
    [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    nextBowler = pickNextBowler(bowlingTeamObj, state.bowler, nextOver);
  }

  const maxLegalBalls = (state.oversPerInnings || 20) * 6;
  const chaseComplete =
    state.currentInnings === 2 &&
    state.targetScore !== null &&
    nextScore >= state.targetScore;
  const inningsComplete =
    nextWickets >= MAX_WICKETS || nextLegalBalls >= maxLegalBalls || chaseComplete;
  const matchComplete = state.currentInnings === 2 && inningsComplete;

  const nextState = {
    ...state,
    score: nextScore,
    wickets: nextWickets,
    legalBalls: nextLegalBalls,
    overs: formatOvers(nextLegalBalls),
    runRate: calculateRunRate(nextScore, nextLegalBalls),
    striker: nextStriker,
    nonStriker: nextNonStriker,
    bowler: nextBowler,
    nextBatterIndex,
    currentOver: nextOver,
    ballInOver: nextBallInOver,
  };

  const ballData = {
    over,
    ballInOver: recordedBallInOver,
    batsman,
    bowler,
    batterRuns,
    extras,
    extraType,
    totalRuns,
    wicket: isWicket,
    dismissalType,
    isLegal,
  };

  return {
    nextState,
    ballData,
    events: {
      overComplete,
      inningsComplete,
      matchComplete,
      chaseComplete,
    },
  };
}

export function determineMatchResult(state) {
  const first = state.previousInningsScore;
  if (!first) {
    return { winner: null, summary: 'Match complete' };
  }

  if (state.score >= state.targetScore) {
    const wicketsRemaining = MAX_WICKETS - state.wickets;
    return {
      winner: state.battingTeam,
      summary: `${state.battingTeam} won by ${wicketsRemaining} wicket${wicketsRemaining === 1 ? '' : 's'}`,
    };
  }

  if (state.score === first.runs) {
    return {
      winner: null,
      summary: 'Match tied',
    };
  }

  const runMargin = first.runs - state.score;
  return {
    winner: first.team,
    summary: `${first.team} won by ${runMargin} run${runMargin === 1 ? '' : 's'}`,
  };
}
