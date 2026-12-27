import { useCallback, useEffect, useRef, useState } from 'react';
import { getMatchApi } from '../services/api';

export const WS_STATUS = Object.freeze({
  CONNECTING: 'CONNECTING',
  CONNECTED: 'CONNECTED',
  RECONNECTING: 'RECONNECTING',
  DISCONNECTED: 'DISCONNECTED',
  ERROR: 'ERROR',
});

function buildWsUrl(matchId, since) {
  const configured = import.meta.env.VITE_WS_URL;
  if (configured) {
    const separator = configured.includes('?') ? '&' : '?';
    return `${configured}${separator}matchId=${encodeURIComponent(matchId)}&since=${since}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
}

function formatOvers(legalBalls) {
  const safe = Math.max(0, Number(legalBalls) || 0);
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

function calcRunRate(totalRuns, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number((totalRuns / (legalBalls / 6)).toFixed(2));
}

export function useLiveMatch(matchId = 'demo') {
  const [scoreboard, setScoreboard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [latestBall, setLatestBall] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [status, setStatus] = useState(WS_STATUS.CONNECTING);
  const [lastSeq, setLastSeq] = useState(0);
  const [error, setError] = useState(null);

  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const attemptRef = useRef(0);
  const unmountedRef = useRef(false);
  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef(new Set());
  const scoreboardRef = useRef(null);

  useEffect(() => {
    scoreboardRef.current = scoreboard;
  }, [scoreboard]);

  const refreshScoreboard = useCallback(async () => {
    try {
      const snap = await getMatchApi(matchId);
      if (unmountedRef.current) return null;
      setScoreboard(snap);
      scoreboardRef.current = snap;

      if (snap.lastSixDeliveries?.length) {
        setLatestBall(snap.lastSixDeliveries[snap.lastSixDeliveries.length - 1]);
      }
      return snap;
    } catch (err) {
      if (!unmountedRef.current) {
        setError(err.response?.data?.error?.message || 'Unable to load match scoreboard.');
      }
      return null;
    }
  }, [matchId]);

  const applyIncomingBall = useCallback(
    (ball) => {
      if (!ball || typeof ball.seq !== 'number') return;

      // Strict deduplication: apply each seq exactly once
      if (seenSeqsRef.current.has(ball.seq)) {
        return;
      }
      seenSeqsRef.current.add(ball.seq);

      if (ball.seq > lastSeqRef.current) {
        lastSeqRef.current = ball.seq;
        setLastSeq(ball.seq);
      }

      setLatestBall(ball);
      setBalls((prev) => {
        const next = [...prev, ball];
        next.sort((a, b) => a.seq - b.seq);
        // Keep bounded feed in memory for UI smoothness
        return next.length > 100 ? next.slice(next.length - 100) : next;
      });

      const currentBoard = scoreboardRef.current;
      // If innings or cycle changed, re-fetch authoritative scoreboard from backend
      if (
        !currentBoard ||
        currentBoard.cycleId !== ball.cycleId ||
        currentBoard.currentInnings !== ball.innings
      ) {
        refreshScoreboard();
        return;
      }

      setScoreboard((prev) => {
        if (!prev) return prev;
        if (prev.cycleId !== ball.cycleId || prev.currentInnings !== ball.innings) {
          return prev;
        }
        const totalRuns = prev.totalRuns + (Number(ball.totalRuns) || 0);
        const totalWickets = Math.min(10, prev.totalWickets + (ball.wicket ? 1 : 0));
        const legalBalls = prev.legalBalls + (ball.isLegal ? 1 : 0);
        const lastSix = [...(prev.lastSixDeliveries || []), ball]
          .sort((a, b) => a.seq - b.seq)
          .slice(-6);

        const updated = {
          ...prev,
          totalRuns,
          totalWickets,
          legalBalls,
          overs: formatOvers(legalBalls),
          runRate: calcRunRate(totalRuns, legalBalls),
          lastSeq: Math.max(prev.lastSeq || 0, ball.seq),
          lastSixDeliveries: lastSix,
        };
        scoreboardRef.current = updated;
        return updated;
      });
    },
    [refreshScoreboard]
  );

  useEffect(() => {
    unmountedRef.current = false;
    seenSeqsRef.current = new Set();
    lastSeqRef.current = 0;
    setLastSeq(0);
    setBalls([]);
    setLatestBall(null);
    setError(null);

    function connect(isReconnect = false) {
      if (unmountedRef.current) return;

      // Never open duplicate sockets
      if (
        wsRef.current &&
        (wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }

      setStatus(isReconnect ? WS_STATUS.RECONNECTING : WS_STATUS.CONNECTING);
      const url = buildWsUrl(matchId, lastSeqRef.current);
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        attemptRef.current = 0;
        setError(null);
        setStatus(WS_STATUS.CONNECTED);
      };

      ws.onmessage = (event) => {
        if (unmountedRef.current) return;
        let payload;
        try {
          payload = JSON.parse(event.data);
        } catch {
          return;
        }

        if (payload?.type === 'ball') {
          applyIncomingBall(payload);
        } else if (payload?.type === 'commentary') {
          setBalls((prev) =>
            prev.map((b) =>
              b.seq === payload.seq
                ? {
                    ...b,
                    commentary: payload.commentary,
                    commentaryStatus: payload.commentaryStatus,
                  }
                : b
            )
          );
          setLatestBall((prev) =>
            prev && prev.seq === payload.seq
              ? {
                  ...prev,
                  commentary: payload.commentary,
                  commentaryStatus: payload.commentaryStatus,
                }
              : prev
          );
        } else if (payload?.type === 'CHAT_MESSAGE' && payload.message) {
          setChatMessages((prev) => {
            if (prev.some((m) => m._id === payload.message._id)) return prev;
            const next = [...prev, payload.message];
            return next.length > 100 ? next.slice(next.length - 100) : next;
          });
        } else if (payload?.type === 'error') {
          setError(payload.message || payload.code || 'WebSocket error');
        }
      };

      ws.onerror = () => {
        if (!unmountedRef.current) {
          setStatus(WS_STATUS.ERROR);
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (unmountedRef.current) {
          setStatus(WS_STATUS.DISCONNECTED);
          return;
        }

        setStatus(WS_STATUS.RECONNECTING);
        const delay = Math.min(1000 * 2 ** attemptRef.current, 8000);
        attemptRef.current += 1;
        reconnectTimerRef.current = setTimeout(() => {
          connect(true);
        }, delay);
      };
    }

    async function init() {
      const snap = await refreshScoreboard();
      if (unmountedRef.current) return;
      if (snap && typeof snap.lastSeq === 'number') {
        lastSeqRef.current = snap.lastSeq;
        setLastSeq(snap.lastSeq);
        // Mark seeded lastSixDeliveries as seen so we don't double-count them on replay
        for (const b of snap.lastSixDeliveries || []) {
          seenSeqsRef.current.add(b.seq);
        }
        setBalls(snap.lastSixDeliveries || []);
      }
      connect(false);
    }

    init();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [matchId, applyIncomingBall, refreshScoreboard]);

  return {
    scoreboard,
    balls,
    latestBall,
    chatMessages,
    setChatMessages,
    status,
    lastSeq,
    error,
    refreshScoreboard,
  };
}
