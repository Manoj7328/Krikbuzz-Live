import { useEffect, useState } from 'react';
import { Shield, Users, Loader2, AlertCircle } from 'lucide-react';
import { getAdminStatusApi } from '../services/api';

export function AdminPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    getAdminStatusApi()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.error?.message || 'Failed to load admin status.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-amber-500/20 bg-slate-900 p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100">Admin Console</h1>
            <p className="text-sm text-slate-400">Protected by JWT & admin role authorization</p>
          </div>
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
          Loading admin stats...
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {data?.stats && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <div className="flex items-center gap-2 text-slate-400">
              <Users className="h-4 w-4 text-emerald-400" />
              <span className="text-xs font-medium uppercase tracking-wide">Total Users</span>
            </div>
            <p className="mt-2 text-3xl font-bold text-slate-100">{data.stats.totalUsers}</p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Fans</span>
            <p className="mt-2 text-3xl font-bold text-emerald-400">{data.stats.fanCount}</p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Admins</span>
            <p className="mt-2 text-3xl font-bold text-amber-400">{data.stats.adminCount}</p>
          </div>
        </div>
      )}
    </section>
  );
}
