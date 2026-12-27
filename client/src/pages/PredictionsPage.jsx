import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Target,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  getMatchPredictionsApi,
  getMyPredictionsApi,
  submitPredictionApi,
} from '../services/api';

function StatusBadge({ status, isCorrect }) {
  if (status === 'EVALUATED') {
    if (isCorrect) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Correct
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-300">
        <XCircle className="h-3.5 w-3.5" />
        Missed
      </span>
    );
  }
  if (status === 'LOCKED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-300">
        <Lock className="h-3.5 w-3.5" />
        Locked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-300">
      <Clock className="h-3.5 w-3.5" />
      Open
    </span>
  );
}

export function PredictionsPage() {
  const [matchData, setMatchData] = useState(null);
  const [myHistory, setMyHistory] = useState([]);
  const [summary, setSummary] = useState({ total: 0, evaluated: 0, correct: 0, totalPoints: 0, accuracy: 0 });
  const [selections, setSelections] = useState({});
  const [pendingType, setPendingType] = useState(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null); // { type: 'success'|'error', message }

  const loadData = useCallback(async () => {
    try {
      const [matchRes, myRes] = await Promise.all([
        getMatchPredictionsApi('demo'),
        getMyPredictionsApi(),
      ]);
      setMatchData(matchRes);
      setMyHistory(myRes.predictions || []);
      setSummary(myRes.summary || { total: 0, evaluated: 0, correct: 0, totalPoints: 0, accuracy: 0 });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Unable to load predictions.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 6000);
    return () => clearInterval(interval);
  }, [loadData]);

  async function handleSubmit(type) {
    const value = selections[type];
    if (!value || pendingType) return;

    setPendingType(type);
    setFeedback(null);

    try {
      await submitPredictionApi({
        matchId: matchData.matchId,
        cycleId: matchData.cycleId,
        predictionType: type,
        predictionValue: value,
      });
      setFeedback({ type: 'success', message: 'Prediction submitted and saved!' });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.error?.message || 'Failed to submit prediction.',
      });
    } finally {
      setPendingType(null);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
        Loading predictions...
      </div>
    );
  }

  const submittedMap = new Map(
    (matchData?.myPredictions || []).map((p) => [p.predictionType, p])
  );

  return (
    <section className="space-y-6">
      {/* Header & Summary */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-100">Predictions</h1>
              <p className="text-xs text-slate-400">
                Cycle #{matchData?.cycleNumber} • Innings {matchData?.currentInnings} ({matchData?.overs} ov)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-center">
              <p className="font-bold text-emerald-400">{summary.totalPoints}</p>
              <p className="text-slate-500">Points</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-center">
              <p className="font-bold text-slate-100">
                {summary.correct}/{summary.evaluated}
              </p>
              <p className="text-slate-500">Correct</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-center">
              <p className="font-bold text-sky-400">{summary.accuracy}%</p>
              <p className="text-slate-500">Accuracy</p>
            </div>
          </div>
        </div>

        <p className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2.5 text-xs text-slate-400">
          Predictions lock automatically on the server when the match reaches each cutoff. Points are
          awarded once per prediction after the relevant innings or match cycle completes.
        </p>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {feedback.message}
        </div>
      )}

      {/* Prediction Cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        {(matchData?.predictionTypes || []).map((item) => {
          const existing = submittedMap.get(item.predictionType);
          const isLocked = item.locked;
          const isPending = pendingType === item.predictionType;
          const selectedValue = selections[item.predictionType] || '';

          return (
            <div
              key={item.predictionType}
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900 p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-100">{item.label}</h2>
                    <p className="mt-0.5 text-xs text-slate-400">{item.description}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                    +{item.points} pts
                  </span>
                </div>

                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Lock className="h-3 w-3" />
                  {item.lockRule}
                </p>

                {existing ? (
                  <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-3">
                    <div>
                      <p className="text-xs text-slate-500">Your prediction</p>
                      <p className="text-sm font-semibold text-slate-100">
                        {existing.predictionValue}
                      </p>
                    </div>
                    <StatusBadge status={existing.status} isCorrect={existing.isCorrect} />
                  </div>
                ) : isLocked ? (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3.5 py-3 text-xs text-amber-300">
                    <Lock className="h-4 w-4 shrink-0" />
                    This prediction is locked for the current cycle. Wait for the next cycle!
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    {item.options.map((opt) => {
                      const active = selectedValue === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setSelections((prev) => ({ ...prev, [item.predictionType]: opt }))
                          }
                          className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                              : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {!existing && !isLocked && (
                <button
                  type="button"
                  disabled={!selectedValue || Boolean(pendingType)}
                  onClick={() => handleSubmit(item.predictionType)}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isPending ? 'Submitting...' : 'Submit Prediction'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* My Predictions History */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            My Predictions
          </h2>
        </div>

        {myHistory.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-950 p-6 text-center text-sm text-slate-500">
            You haven&apos;t made any predictions yet. Pick an open card above to get started!
          </p>
        ) : (
          <div className="space-y-2">
            {myHistory.map((p) => (
              <div
                key={p._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-200">
                    {p.predictionType.replace(/_/g, ' ')} —{' '}
                    <span className="text-emerald-300">{p.predictionValue}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {p.cycleId}
                    {p.actualResult ? ` • Result: ${p.actualResult}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-amber-300">
                    {p.status === 'EVALUATED' ? `+${p.pointsAwarded} pts` : '—'}
                  </span>
                  <StatusBadge status={p.status} isCorrect={p.isCorrect} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
