import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Bot, Loader2, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { askAiApi } from '../services/api';

const QUICK_QUESTIONS = [
  'What is the current score?',
  'Who is currently batting?',
  'Who scored the most runs?',
];

export function AskAiPanel({ matchId = 'demo' }) {
  const { isAuthenticated } = useAuth();
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submitQuestion(text) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError('');
    setLoading(true);
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);

    try {
      const res = await askAiApi({ matchId, question: trimmed });
      setMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text: res.answer,
          available: res.available,
        },
      ]);
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Unable to reach AI assistant.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitQuestion(question);
  }

  return (
    <div className="flex h-[420px] flex-col rounded-2xl border border-slate-800 bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-100">Ask AI</h2>
        </div>
        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
          Grounded
        </span>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-4 text-sm">
        {messages.length === 0 ? (
          <div className="space-y-3 text-xs text-slate-400">
            <p>Ask questions about the ongoing match using verified live MongoDB stats.</p>
            {isAuthenticated && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={loading}
                    onClick={() => submitQuestion(q)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-left text-[11px] text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'ml-8 bg-emerald-500/15 text-emerald-100 border border-emerald-500/20'
                  : m.available === false
                    ? 'mr-8 bg-amber-500/10 text-amber-200 border border-amber-500/20'
                    : 'mr-8 bg-slate-950 text-slate-200 border border-slate-800'
              }`}
            >
              {m.role === 'ai' && (
                <span className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-400">
                  <Bot className="h-3 w-3" />
                  Krikbuzz AI
                </span>
              )}
              {m.text}
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            Checking live match facts...
          </div>
        )}
      </div>

      {error && (
        <div className="mx-4 mb-2 flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </div>
      )}

      <div className="border-t border-slate-800 p-3">
        {isAuthenticated ? (
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={300}
              placeholder="Ask about score, batters, overs..."
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-500 px-3 py-2 text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Send question"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        ) : (
          <p className="text-center text-xs text-slate-400">
            <Link to="/login" className="font-medium text-emerald-400 hover:text-emerald-300">
              Sign in
            </Link>{' '}
            to ask AI questions about the live match.
          </p>
        )}
      </div>
    </div>
  );
}
