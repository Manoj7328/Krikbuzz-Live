import { useEffect, useState } from 'react';
import { AlertCircle, Award, Loader2, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getLeaderboardApi, getMyLeaderboardRankApi } from '../services/api';

export function LeaderboardPage() {
  const { isAuthenticated, user } = useAuth();
  const [rows, setRows] = useState([]);
  const [myEntry, setMyEntry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const boardRes = await getLeaderboardApi(50);
        if (active) setRows(boardRes.leaderboard || []);

        if (isAuthenticated) {
          const meRes = await getMyLeaderboardRankApi();
          if (active) setMyEntry(meRes.entry || null);
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.error?.message || 'Unable to load leaderboard.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100">Leaderboard</h1>
            <p className="text-xs text-slate-400">
              Ranked by total evaluated points, correct predictions, accuracy, and name
            </p>
          </div>
        </div>
      </div>

      {isAuthenticated && myEntry && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex items-center gap-3">
            <Award className="h-6 w-6 text-emerald-400" />
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-emerald-300">
                Your Standing
              </p>
              <p className="text-sm font-semibold text-slate-100">
                {myEntry.username} —{' '}
                {myEntry.rank ? `Rank #${myEntry.rank}` : 'Unranked (no evaluated predictions yet)'}
              </p>
            </div>
          </div>
          <div className="flex gap-4 text-xs">
            <span className="font-semibold text-emerald-300">{myEntry.totalPoints} pts</span>
            <span className="text-slate-300">
              {myEntry.correctPredictions}/{myEntry.totalEvaluated} correct
            </span>
            <span className="text-slate-300">{myEntry.accuracy}% acc</span>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 py-12 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
          Loading leaderboard...
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-500">
          No evaluated predictions yet. Make predictions to claim the #1 spot!
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3 text-right">Points</th>
                <th className="px-4 py-3 text-right">Correct</th>
                <th className="px-4 py-3 text-right">Evaluated</th>
                <th className="px-4 py-3 text-right">Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((row) => {
                const isMe = user?._id && row.userId === user._id;
                return (
                  <tr
                    key={row.userId}
                    className={isMe ? 'bg-emerald-500/10' : 'hover:bg-slate-800/40'}
                  >
                    <td className="px-4 py-3 font-bold text-slate-200">#{row.rank}</td>
                    <td className="px-4 py-3 font-medium text-slate-100">
                      {row.username}
                      {isMe && (
                        <span className="ml-2 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          You
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-400">
                      {row.totalPoints}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-300">
                      {row.correctPredictions}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-400">{row.totalEvaluated}</td>
                    <td className="px-4 py-3 text-right text-sky-300">{row.accuracy}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
