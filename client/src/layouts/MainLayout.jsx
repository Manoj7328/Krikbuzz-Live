import { Link, NavLink, Outlet } from 'react-router-dom';
import { LogOut, Radio, Shield, Target, Trophy, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function desktopNavClass({ isActive }) {
  return `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
    isActive
      ? 'bg-emerald-500/15 text-emerald-300'
      : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
  }`;
}

function mobileNavClass({ isActive }) {
  return `flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition ${
    isActive ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
  }`;
}

export function MainLayout() {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const { showToast } = useToast();

  function handleLogout() {
    logout();
    showToast('Signed out successfully.', 'info');
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-6">
            <Link to="/" className="flex shrink-0 items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                <Radio className="h-4 w-4" />
              </div>
              <span className="text-base font-bold tracking-tight sm:text-lg">
                Krikbuzz <span className="text-emerald-400">Live</span>
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              <NavLink to="/" end className={desktopNavClass}>
                <Radio className="h-4 w-4" />
                Live Match
              </NavLink>
              <NavLink to="/predictions" className={desktopNavClass}>
                <Target className="h-4 w-4" />
                Predictions
              </NavLink>
              <NavLink to="/leaderboard" className={desktopNavClass}>
                <Trophy className="h-4 w-4" />
                Leaderboard
              </NavLink>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isAuthenticated ? (
              <>
                <NavLink
                  to="/dashboard"
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-slate-800 text-emerald-300'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                    }`
                  }
                >
                  <User className="h-4 w-4 text-emerald-400" />
                  <span className="hidden max-w-[120px] truncate sm:inline">{user?.name}</span>
                </NavLink>

                {isAdmin && (
                  <NavLink
                    to="/admin"
                    className={({ isActive }) =>
                      `inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
                        isActive
                          ? 'bg-amber-500/25 text-amber-200'
                          : 'bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                      }`
                    }
                  >
                    <Shield className="h-4 w-4" />
                    <span className="hidden sm:inline">Admin</span>
                  </NavLink>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-sm font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300"
                  aria-label="Logout"
                  title="Logout"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden lg:inline">Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-slate-100 sm:px-3 sm:text-sm"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 sm:px-3 sm:text-sm"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 pb-24 sm:px-4 sm:py-7 md:pb-10">
        <Outlet />
      </main>

      <footer className="hidden border-t border-slate-800/80 bg-slate-950 py-4 text-center text-xs text-slate-500 md:block">
        Krikbuzz Live • Simulated demo match centre with WebSockets, predictions &amp; grounded AI
      </footer>

      {/* Mobile bottom tab navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-20 flex border-t border-slate-800 bg-slate-900/95 backdrop-blur md:hidden"
      >
        <NavLink to="/" end className={mobileNavClass}>
          <Radio className="h-4 w-4" />
          <span>Live</span>
        </NavLink>
        <NavLink to="/predictions" className={mobileNavClass}>
          <Target className="h-4 w-4" />
          <span>Predict</span>
        </NavLink>
        <NavLink to="/leaderboard" className={mobileNavClass}>
          <Trophy className="h-4 w-4" />
          <span>Leaders</span>
        </NavLink>
        <NavLink to={isAuthenticated ? '/dashboard' : '/login'} className={mobileNavClass}>
          <User className="h-4 w-4" />
          <span>{isAuthenticated ? 'Profile' : 'Login'}</span>
        </NavLink>
      </nav>
    </div>
  );
}
