import { ShieldCheck, Trophy, UserCircle2, LogOut } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function DashboardPage() {
  const { user, isAdmin, logout } = useAuth();

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
            <UserCircle2 className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100">{user?.name}</h1>
            <p className="text-sm text-slate-400">{user?.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
              isAdmin
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
            }`}
          >
            {user?.role}
          </span>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center gap-2 text-emerald-400">
            <Trophy className="h-5 w-5" />
            <h2 className="text-sm font-semibold text-slate-200">Prediction Stats</h2>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-100">{user?.totalPoints ?? 0}</p>
          <p className="mt-1 text-xs text-slate-400">Total leaderboard points</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center gap-2 text-sky-400">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="text-sm font-semibold text-slate-200">Account Status</h2>
          </div>
          <p className="mt-3 text-lg font-semibold text-emerald-400">Authenticated Session Active</p>
          <p className="mt-1 text-xs text-slate-400">
            Role: <span className="font-medium text-slate-200">{user?.role}</span>
          </p>
          {isAdmin && (
            <Link
              to="/admin"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:text-amber-200"
            >
              Open Admin Console →
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
