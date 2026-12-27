import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { calculateRunRate, formatOvers } from './cricketScoringService.js';
import { generateGeminiText, getGeminiModel, isGeminiConfigured } from './geminiClient.js';
import { wsHub } from '../websocket/wsHub.js';

const MAX_WICKETS = 10;

/**
 * Builds an authoritative, MongoDB-backed match facts snapshot for Gemini grounding.
 * Gemini only ever sees stats computed directly from persisted database records.
 */
export async function buildMatchContext(matchId = 'demo') {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return null;

  const [recentBalls, cycleBalls] = await Promise.all([
    Ball.find({ matchId, cycleId: match.cycleId })
      .sort({ seq: -1 })
      .limit(12)
      .lean(),
    Ball.find({ matchId, cycleId: match.cycleId, innings: match.currentInnings })
      .select('batsman bowler batterRuns extras extraType totalRuns wicket isLegal')
      .lean(),
  ]);

  recentBalls.reverse();

  // Compute top batters & bowlers from persisted cycle balls
  const batterMap = new Map();
  const bowlerMap = new Map();

  for (const b of cycleBalls) {
    if (!batterMap.has(b.batsman)) {
      batterMap.set(b.batsman, { name: b.batsman, runs: 0, balls: 0 });
    }
    const bat = batterMap.get(b.batsman);
    bat.runs += b.batterRuns || 0;
    if (b.extraType !== 'WIDE') bat.balls += 1;

    if (!bowlerMap.has(b.bowler)) {
      bowlerMap.set(b.bowler, { name: b.bowler, wickets: 0, runsConceded: 0, legalBalls: 0 });
    }
    const bowl = bowlerMap.get(b.bowler);
    if (b.wicket && b.extraType !== 'WIDE') bowl.wickets += 1;
    if (b.extraType !== 'BYE' && b.extraType !== 'LEG_BYE') {
      bowl.runsConceded += b.totalRuns || 0;
    }
    if (b.isLegal) bowl.legalBalls += 1;
  }

  const topBatters = [...batterMap.values()]
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
    .slice(0, 3);

  const topBowlers = [...bowlerMap.values()]
    .map((b) => ({
      ...b,
      overs: formatOvers(b.legalBalls),
    }))
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)
    .slice(0, 3);

  const maxBalls = (match.oversPerInnings || 20) * 6;
  const ballsRemaining = Math.max(0, maxBalls - (match.legalBalls || 0));
  const wicketsRemaining = Math.max(0, MAX_WICKETS - (match.wickets || 0));
  const crr = calculateRunRate(match.score, match.legalBalls);
  const runsRequired =
    match.currentInnings === 2 && match.targetScore !== null
      ? Math.max(0, match.targetScore - match.score)
      : null;
  const rrr =
    runsRequired !== null && ballsRemaining > 0
      ? Number((runsRequired / (ballsRemaining / 6)).toFixed(2))
      : null;

  const lastSixRuns = recentBalls.slice(-6).reduce((s, b) => s + (b.totalRuns || 0), 0);
  const lastSixWickets = recentBalls.slice(-6).filter((b) => b.wicket).length;
  let momentum = 'Balanced contest';
  if (lastSixWickets >= 2) {
    momentum = `${match.bowlingTeam} on top after ${lastSixWickets} wickets in recent deliveries`;
  } else if (lastSixRuns >= 12) {
    momentum = `${match.battingTeam} accelerating (${lastSixRuns} runs in last 6 deliveries)`;
  }

  return {
    matchId: match.matchId,
    title: match.title,
    cycleId: match.cycleId,
    cycleNumber: match.cycleNumber,
    status: match.status,
    currentInnings: match.currentInnings,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    score: match.score,
    wickets: match.wickets,
    overs: formatOvers(match.legalBalls),
    legalBalls: match.legalBalls,
    currentRunRate: crr,
    requiredRunRate: rrr,
    runsRequired,
    ballsRemaining,
    wicketsRemaining,
    targetScore: match.targetScore ?? null,
    previousInningsScore: match.previousInningsScore || null,
    striker: match.striker,
    nonStriker: match.nonStriker,
    bowler: match.bowler,
    topBatters,
    topBowlers,
    momentum,
    recentBalls: recentBalls.map((b) => ({
      seq: b.seq,
      over: `${b.over}.${b.ballInOver}`,
      batsman: b.batsman,
      bowler: b.bowler,
      batterRuns: b.batterRuns,
      extras: b.extras,
      extraType: b.extraType,
      totalRuns: b.totalRuns,
      wicket: b.wicket,
      dismissalType: b.dismissalType,
      isLegal: b.isLegal,
    })),
  };
}

/**
 * Generates asynchronous AI ball-by-ball commentary AFTER the ball is saved in MongoDB.
 * Uses an atomic NONE/FAILED -> PENDING transition to prevent duplicate generation.
 */
export async function generateBallCommentary(ball, matchSnapshot = null) {
  if (!ball || !ball.matchId || typeof ball.seq !== 'number') {
    return { status: 'SKIPPED', commentary: null };
  }

  // Atomic duplicate guard: only transition if not already PENDING/GENERATED/UNAVAILABLE
  const claimed = await Ball.findOneAndUpdate(
    {
      matchId: ball.matchId,
      seq: ball.seq,
      commentaryStatus: { $in: ['NONE', 'FAILED'] },
    },
    { $set: { commentaryStatus: 'PENDING' } },
    { new: true }
  );

  if (!claimed) {
    return { status: 'DUPLICATE_SKIPPED', commentary: null };
  }

  if (!isGeminiConfigured()) {
    await Ball.findOneAndUpdate(
      { matchId: ball.matchId, seq: ball.seq },
      { $set: { commentaryStatus: 'UNAVAILABLE' } }
    );
    return { status: 'UNAVAILABLE', commentary: null };
  }

  const facts = {
    batsman: ball.batsman,
    bowler: ball.bowler,
    over: `${ball.over}.${ball.ballInOver}`,
    innings: ball.innings,
    batterRuns: ball.batterRuns,
    extras: ball.extras,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    wicket: ball.wicket,
    dismissalType: ball.dismissalType,
    isLegal: ball.isLegal,
    score: matchSnapshot
      ? `${matchSnapshot.totalRuns ?? matchSnapshot.score}/${matchSnapshot.totalWickets ?? matchSnapshot.wickets} (${matchSnapshot.overs} ov)`
      : null,
    battingTeam: matchSnapshot?.battingTeam || null,
    bowlingTeam: matchSnapshot?.bowlingTeam || null,
    targetScore: matchSnapshot?.targetScore ?? null,
  };

  const result = await generateGeminiText({
    systemInstruction:
      'You are an energetic professional cricket commentator. Write 1 crisp sentence (max 28 words) of natural live commentary based ONLY on the provided JSON delivery facts. Never invent historical stats, venues, weather, or unmentioned events.',
    prompt: `DELIVERY_FACTS:\n${JSON.stringify(facts)}`,
    temperature: 0.4,
  });

  if (!result.available) {
    const failStatus = result.reason === 'API_KEY_MISSING' ? 'UNAVAILABLE' : 'FAILED';
    await Ball.findOneAndUpdate(
      { matchId: ball.matchId, seq: ball.seq },
      { $set: { commentaryStatus: failStatus } }
    );
    return { status: failStatus, commentary: null, reason: result.reason };
  }

  const commentary = result.text.slice(0, 320);
  const now = new Date();

  await Ball.findOneAndUpdate(
    { matchId: ball.matchId, seq: ball.seq },
    {
      $set: {
        commentary,
        commentaryStatus: 'GENERATED',
        commentaryGeneratedAt: now,
      },
    }
  );

  // Publish commentary update separately so ball delivery is never blocked
  wsHub.broadcastToMatch(ball.matchId, {
    type: 'commentary',
    matchId: ball.matchId,
    seq: ball.seq,
    commentary,
    commentaryStatus: 'GENERATED',
    timestamp: now.toISOString(),
  });

  return { status: 'GENERATED', commentary };
}

/**
 * Returns authoritative match metrics plus an optional Gemini-generated summary.
 */
export async function getMatchInsights(matchId = 'demo') {
  const context = await buildMatchContext(matchId);
  if (!context) return null;

  let aiSummary = null;
  let aiAvailable = false;
  let unavailableReason = null;

  if (isGeminiConfigured()) {
    const result = await generateGeminiText({
      systemInstruction:
        'You are a concise cricket analyst. Summarize the current match situation in 2 short sentences using ONLY the provided JSON facts. Never invent stats or predictions.',
      prompt: `MATCH_FACTS:\n${JSON.stringify(context)}`,
      temperature: 0.3,
    });
    if (result.available) {
      aiSummary = result.text;
      aiAvailable = true;
    } else {
      unavailableReason = result.reason;
    }
  } else {
    unavailableReason = 'API_KEY_MISSING';
  }

  return {
    matchId: context.matchId,
    cycleId: context.cycleId,
    currentInnings: context.currentInnings,
    battingTeam: context.battingTeam,
    bowlingTeam: context.bowlingTeam,
    score: context.score,
    wickets: context.wickets,
    overs: context.overs,
    currentRunRate: context.currentRunRate,
    requiredRunRate: context.requiredRunRate,
    runsRequired: context.runsRequired,
    ballsRemaining: context.ballsRemaining,
    wicketsRemaining: context.wicketsRemaining,
    targetScore: context.targetScore,
    topBatters: context.topBatters,
    topBowlers: context.topBowlers,
    momentum: context.momentum,
    aiAvailable,
    aiSummary,
    unavailableReason,
    model: getGeminiModel(),
  };
}

/**
 * Answers a fan's question grounded strictly in live MongoDB match facts.
 */
export async function askMatchQuestion({ matchId = 'demo', question }) {
  const context = await buildMatchContext(matchId);
  if (!context) {
    return {
      found: false,
      available: false,
      answer: `Match "${matchId}" was not found.`,
    };
  }

  if (!isGeminiConfigured()) {
    return {
      found: true,
      available: false,
      reason: 'API_KEY_MISSING',
      matchId: context.matchId,
      cycleId: context.cycleId,
      model: getGeminiModel(),
      grounded: true,
      answer: 'AI assistant is currently unavailable because the Gemini API key is not configured on the server.',
    };
  }

  const systemInstruction = [
    'You are the Krikbuzz Live match assistant.',
    'Answer the user question ONLY using the JSON MATCH_FACTS provided.',
    'Do NOT invent, estimate, or hallucinate any cricket statistics, career records, weather, pitch reports, or historical facts not present in MATCH_FACTS.',
    'If MATCH_FACTS does not contain enough information to answer the question, reply exactly: "That information is not available in the current live match data."',
    'Keep answers concise, friendly, and accurate (max 3 sentences).',
  ].join(' ');

  const result = await generateGeminiText({
    systemInstruction,
    prompt: `MATCH_FACTS:\n${JSON.stringify(context)}\n\nUSER_QUESTION:\n${question}`,
    temperature: 0.1,
  });

  if (!result.available) {
    return {
      found: true,
      available: false,
      reason: result.reason,
      matchId: context.matchId,
      cycleId: context.cycleId,
      model: result.model,
      grounded: true,
      answer:
        result.reason === 'TIMEOUT'
          ? 'AI assistant timed out. Please try again in a moment.'
          : 'AI assistant is temporarily unavailable. Please try again shortly.',
    };
  }

  return {
    found: true,
    available: true,
    reason: null,
    matchId: context.matchId,
    cycleId: context.cycleId,
    model: result.model,
    grounded: true,
    answer: result.text,
  };
}
