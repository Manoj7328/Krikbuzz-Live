import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Loader2, MessageSquare, Send, ShieldAlert, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getChatHistoryApi, postChatMessageApi } from '../services/api';
import { WS_STATUS } from '../hooks/useLiveMatch';

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function FanChatPanel({ matchId = 'demo', messages, setMessages, wsStatus }) {
  const { isAuthenticated, user } = useAuth();
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [rejected, setRejected] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    let active = true;

    getChatHistoryApi(matchId, 50)
      .then((res) => {
        if (active) setMessages(res.messages || []);
      })
      .catch(() => {
        if (active) setError('Unable to load chat history.');
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });

    return () => {
      active = false;
    };
  }, [matchId, setMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleSend(e) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError('');
    setRejected('');

    try {
      const res = await postChatMessageApi(matchId, trimmed);
      setInput('');
      if (res?.message) {
        setMessages((prev) =>
          prev.some((m) => m._id === res.message._id) ? prev : [...prev, res.message]
        );
      }
    } catch (err) {
      const code = err.response?.data?.error?.code;
      const msg = err.response?.data?.error?.message || 'Unable to send message.';
      if (code === 'MESSAGE_REJECTED') {
        setRejected(msg);
      } else {
        setError(msg);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-[420px] flex-col rounded-2xl border border-slate-800 bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-slate-100">Fan Chat</h2>
        </div>
        <div className="flex items-center gap-2">
          {wsStatus === WS_STATUS.CONNECTED ? (
            <Wifi className="h-3.5 w-3.5 text-emerald-400" title="Live connected" />
          ) : wsStatus ? (
            <WifiOff className="h-3.5 w-3.5 text-amber-400" title={wsStatus} />
          ) : null}
          <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300">
            Moderated
          </span>
        </div>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-4 text-xs">
        {loadingHistory ? (
          <div className="flex items-center gap-2 text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
            Loading messages...
          </div>
        ) : messages.length === 0 ? (
          <p className="text-slate-500">No messages yet. Start the cricket banter!</p>
        ) : (
          messages.map((m) => {
            const isMine = user?._id && m.userId === user._id;
            return (
              <div
                key={m._id}
                className={`rounded-xl border px-3 py-2 ${
                  isMine
                    ? 'ml-6 border-emerald-500/25 bg-emerald-500/10'
                    : 'mr-6 border-slate-800 bg-slate-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-semibold ${isMine ? 'text-emerald-200' : 'text-sky-300'}`}
                  >
                    {isMine ? `${m.userName} (You)` : m.userName}
                    {m.userRole === 'admin' && (
                      <span className="ml-1.5 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] uppercase text-amber-300">
                        admin
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] text-slate-500">{formatTime(m.createdAt)}</span>
                </div>
                <p className="mt-1 break-words text-slate-200">{m.message}</p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {rejected && (
        <div className="mx-4 mb-2 flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          {rejected}
        </div>
      )}

      {error && (
        <div className="mx-4 mb-2 flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </div>
      )}

      <div className="border-t border-slate-800 p-3">
        {isAuthenticated ? (
          <form onSubmit={handleSend} className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={300}
              placeholder="Say something about the match..."
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center justify-center rounded-xl bg-sky-500 px-3 py-2 text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Send chat message"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        ) : (
          <p className="text-center text-xs text-slate-400">
            <Link to="/login" className="font-medium text-sky-400 hover:text-sky-300">
              Sign in
            </Link>{' '}
            to join the live fan chat.
          </p>
        )}
      </div>
    </div>
  );
}
