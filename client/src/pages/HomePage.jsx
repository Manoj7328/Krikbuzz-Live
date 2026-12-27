import { Activity, AlertCircle, Loader2, Radio, Sparkles, Trophy, Wifi, WifiOff } from 'lucide-react';
import { useLiveMatch, WS_STATUS } from '../hooks/useLiveMatch';
import { AskAiPanel } from '../components/AskAiPanel';
import { FanChatPanel } from '../components/FanChatPanel';

function getBallBadge(ball) {
  if (ball.wicket) {
    return { label: 'W', classes: 'bg-rose-500/20 text-rose-300 border-rose-500/40' };
  }
  if (ball.extraType === 'WIDE') {
    return { label: `${ball.totalRuns}WD`, classes: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
  }
  if (ball.extraType === 'NO_BALL') {
    return { label: `${ball.totalRuns}NB`, classes: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
  }
  if (ball.extraType === 'BYE') {
    return { label: `${ball.extras}B`, classes: 'bg-sky-500/20 text-sky-300 border-sky-500/40' };
  }
  if (ball.extraType === 'LEG_BYE') {
    return { label: `${ball.extras}LB`, classes: 'bg-sky-500/20 text-sky-300 border-sky-500/40' };
  }
  if (ball.batterRuns === 6) {
    return { label: '6', classes: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50' };
  }
  if (ball.batterRuns === 4) {
    return { label: '4', classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' };
  }
  return {
    label: String(ball.totalRuns),
    classes: 'bg-slate-800 text-slate-200 border-slate-700',
  };
}

function ConnectionBadge({ status }) {
  const styles = {
    [WS_STATUS.CONNECTED]: {
      text: 'Live',
      icon: <Wifi className="h-3.5 w-3.5" />,
      classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    [WS_STATUS.CONNECTING]: {
      text: 'Connecting',
      icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
      classes: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    },
    [WS_STATUS.RECONNECTING]: {
      text: 'Reconnecting',
      icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
      classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
    [WS_STATUS.DISCONNECTED]: {
      text: 'Disconnected',
      icon: <WifiOff className="h-3.5 w-3.5" />,
      classes: 'bg-slate-800 text-slate-400 border-slate-700',
    },
    [WS_STATUS.ERROR]: {
      text: 'Connection Error',
      icon: <AlertCircle className="h-3.5 w-3.5" />,
      classes: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    },
  };

  const current = styles[status] || styles[WS_STATUS.DISCONNECTED];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${current.classes}`}
    >
      {current.icon}
      {current.text}
    </span>
  );
}

export function HomePage() {
  const { scoreboard, latestBall, balls, chatMessages, setChatMessages, status, lastSeq, error } =
    useLiveMatch('demo');

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-100 sm:text-lg">
                {scoreboard?.title || 'Chennai Super Kings vs Mumbai Indians'}
              </h1>
              <p className="text-xs text-slate-400">
                Demo T20 • Innings {scoreboard?.currentInnings || 1} • Cycle #{scoreboard?.cycleNumber || 1}
              </p>
            </div>
          </div>

          <ConnectionBadge status={status} />
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {!scoreboard ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
            Loading live scoreboard...
          </div>
        ) : (
          <>
            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">
                  {scoreboard.battingTeam} Batting
                </p>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="text-4xl font-extrabold tracking-tight text-slate-100 sm:text-5xl">
                    {scoreboard.totalRuns}/{scoreboard.totalWickets}
                  </span>
                  <span className="text-lg font-medium text-slate-400">
                    ({scoreboard.overs} ov)
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                  <span>
                    Run Rate:{' '}
                    <span className="font-semibold text-slate-200">{scoreboard.runRate.toFixed(2)}</span>
                  </span>
                  <span>
                    Legal Balls:{' '}
                    <span className="font-semibold text-slate-200">{scoreboard.legalBalls}</span>
                  </span>
                  {scoreboard.targetScore && (() => {
                    const maxBalls = (scoreboard.oversPerInnings || 20) * 6;
                    const ballsRem = Math.max(0, maxBalls - (scoreboard.legalBalls || 0));
                    const runsReq = Math.max(0, scoreboard.targetScore - scoreboard.totalRuns);
                    const rrr = ballsRem > 0 ? (runsReq / (ballsRem / 6)).toFixed(2) : '0.00';
                    return (
                      <>
                        <span>
                          Target:{' '}
                          <span className="font-semibold text-amber-300">{scoreboard.targetScore}</span>
                        </span>
                        <span>
                          Need:{' '}
                          <span className="font-semibold text-amber-200">
                            {runsReq} off {ballsRem}b
                          </span>
                        </span>
                        <span>
                          RRR:{' '}
                          <span className="font-semibold text-amber-300">{rrr}</span>
                        </span>
                      </>
                    );
                  })()}
                  <span>
                    Seq: <span className="font-mono text-slate-300">#{lastSeq}</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(scoreboard.lastSixDeliveries || []).map((ball) => {
                  const badge = getBallBadge(ball);
                  return (
                    <span
                      key={ball.seq}
                      title={`${ball.over}.${ball.ballInOver} — ${ball.batsman} (${ball.totalRuns})`}
                      className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-full border px-2 text-xs font-bold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  );
                })}
              </div>
            </div>

            {scoreboard.previousInningsScore && (
              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2.5 text-xs text-slate-400">
                1st Innings: <span className="font-semibold text-slate-200">{scoreboard.previousInningsScore.team}</span>{' '}
                {scoreboard.previousInningsScore.runs}/{scoreboard.previousInningsScore.wickets} (
                {scoreboard.previousInningsScore.overs} ov)
              </div>
            )}

            {scoreboard.lastResult?.summary && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-2 text-xs text-emerald-300">
                <Trophy className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Previous cycle: <strong className="font-semibold">{scoreboard.lastResult.summary}</strong>
                </span>
              </div>
            )}

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Striker</p>
                <p className="mt-1 text-sm font-semibold text-slate-100">{scoreboard.striker || '—'}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Non-Striker</p>
                <p className="mt-1 text-sm font-semibold text-slate-100">{scoreboard.nonStriker || '—'}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <p className="text-[11px] uppercase tracking-wider text-slate-500">Bowler</p>
                <p className="mt-1 text-sm font-semibold text-slate-100">{scoreboard.bowler || '—'}</p>
              </div>
            </div>
          </>
        )}
      </div>

      {latestBall && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Activity className="h-4 w-4 text-emerald-400" />
            Latest Deliveries
          </div>
          <div className="space-y-2">
            {[...balls]
              .sort((a, b) => b.seq - a.seq)
              .slice(0, 8)
              .map((ball) => {
                const badge = getBallBadge(ball);
                return (
                  <div
                    key={ball.seq}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex h-7 min-w-[2rem] items-center justify-center rounded-lg border px-1.5 text-xs font-bold ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                      <div>
                        <p className="text-sm font-medium text-slate-200">
                          {ball.over}.{ball.ballInOver} • {ball.bowler} to {ball.batsman}
                        </p>
                        <p className="text-xs text-slate-500">
                          {ball.wicket
                            ? `OUT (${ball.dismissalType})`
                            : `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}${ball.extraType !== 'NONE' ? ` (${ball.extraType})` : ''}`}
                        </p>
                        {ball.commentary ? (
                          <p className="mt-1 flex items-start gap-1 text-xs text-emerald-300/90">
                            <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
                            <span>
                              <strong className="font-medium">AI:</strong> {ball.commentary}
                            </span>
                          </p>
                        ) : ball.commentaryStatus === 'PENDING' ? (
                          <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Generating AI commentary...
                          </p>
                        ) : ball.commentaryStatus === 'UNAVAILABLE' ? (
                          <p className="mt-1 text-[11px] italic text-slate-600">
                            AI commentary unavailable
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <span className="font-mono text-xs text-slate-500">#{ball.seq}</span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <AskAiPanel matchId="demo" />
        <FanChatPanel
          matchId="demo"
          messages={chatMessages}
          setMessages={setChatMessages}
          wsStatus={status}
        />
      </div>
    </section>
  );
}
