import { WebSocketServer, WebSocket } from 'ws';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';

const WS_PATH = '/ws';
const MAX_REPLAY_BUFFER = 1000;
const MAX_BUFFERED_BYTES = 1024 * 1024; // 1 MB slow-client threshold
const MATCH_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export function formatBallMessage(ball) {
  return {
    type: 'ball',
    seq: ball.seq,
    matchId: ball.matchId,
    cycleId: ball.cycleId,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    batsman: ball.batsman,
    bowler: ball.bowler,
    batterRuns: ball.batterRuns,
    extras: ball.extras,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    wicket: ball.wicket,
    dismissalType: ball.dismissalType ?? null,
    isLegal: ball.isLegal,
    commentary: ball.commentary ?? null,
    timestamp: ball.timestamp instanceof Date ? ball.timestamp.toISOString() : ball.timestamp,
  };
}

class MatchWebSocketHub {
  constructor() {
    this.wss = null;
    this.matchSubscribers = new Map(); // matchId -> Set<ClientRecord>
    this.heartbeatTimer = null;
    this.errorCount = 0;
    this.heartbeatIntervalMs = 25000;
    this.maxReplayBuffer = MAX_REPLAY_BUFFER;
    this.maxBufferedBytes = MAX_BUFFERED_BYTES;
  }

  attach(httpServer, options = {}) {
    if (this.wss) {
      return this.wss;
    }

    this.heartbeatIntervalMs = options.heartbeatIntervalMs || 25000;
    this.maxReplayBuffer = options.maxReplayBuffer || MAX_REPLAY_BUFFER;
    this.maxBufferedBytes = options.maxBufferedBytes || MAX_BUFFERED_BYTES;

    this.wss = new WebSocketServer({
      server: httpServer,
      path: WS_PATH,
    });

    this.wss.on('connection', (ws, req) => {
      this.handleConnection(ws, req).catch((err) => {
        this.errorCount += 1;
        console.error('WebSocket connection error:', err.message);
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close(1011, 'INTERNAL_ERROR');
        }
      });
    });

    this.wss.on('error', (err) => {
      this.errorCount += 1;
      console.error('WebSocket server error:', err.message);
    });

    this.heartbeatTimer = setInterval(() => this.runHeartbeat(), this.heartbeatIntervalMs);
    console.log(`WebSocket server attached at ${WS_PATH} (heartbeat: ${this.heartbeatIntervalMs}ms)`);
    return this.wss;
  }

  parseAndValidateParams(reqUrl) {
    const url = new URL(reqUrl, 'http://localhost');
    const matchId = url.searchParams.get('matchId');
    const rawSince = url.searchParams.get('since');

    if (!matchId || !MATCH_ID_PATTERN.test(matchId)) {
      return { valid: false, reason: 'INVALID_MATCH_ID' };
    }

    let since = 0;
    if (rawSince !== null) {
      if (!/^\d+$/.test(rawSince)) {
        return { valid: false, reason: 'INVALID_SINCE_PARAM' };
      }
      since = Number(rawSince);
      if (!Number.isSafeInteger(since) || since < 0) {
        return { valid: false, reason: 'INVALID_SINCE_PARAM' };
      }
    }

    return { valid: true, matchId, since };
  }

  async handleConnection(ws, req) {
    const params = this.parseAndValidateParams(req.url || '');
    if (!params.valid) {
      this.safeSendJson(ws, { type: 'error', code: params.reason, message: `Invalid parameter: ${params.reason}` });
      ws.close(1008, params.reason);
      return;
    }

    const { matchId, since } = params;

    // Validate match exists
    const matchDoc = await Match.findOne({ matchId }).select('lastSeq').lean();
    if (!matchDoc) {
      this.safeSendJson(ws, { type: 'error', code: 'MATCH_NOT_FOUND', message: `Match "${matchId}" not found` });
      ws.close(1008, 'MATCH_NOT_FOUND');
      return;
    }

    const client = {
      ws,
      matchId,
      state: 'REPLAYING',
      replayBuffer: [],
      lastSentSeq: since,
      isAlive: true,
    };

    // Register immediately in REPLAYING state BEFORE querying MongoDB
    // so live balls published during replay are buffered and never lost.
    this.addSubscriber(matchId, client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      this.handleClientMessage(client, data);
    });

    ws.on('close', () => {
      this.removeSubscriber(matchId, client);
    });

    ws.on('error', () => {
      this.errorCount += 1;
      this.removeSubscriber(matchId, client);
    });

    // Perform atomic replay-to-live handoff
    await this.replayAndTransitionToLive(client, since);
  }

  async replayAndTransitionToLive(client, since) {
    // Capture consistent high-water seq from persisted balls
    const latestBall = await Ball.findOne({ matchId: client.matchId })
      .sort({ seq: -1 })
      .select('seq')
      .lean();

    const highWaterSeq = latestBall?.seq || 0;

    if (highWaterSeq > since) {
      const missedBalls = await Ball.find({
        matchId: client.matchId,
        seq: { $gt: since, $lte: highWaterSeq },
      })
        .sort({ seq: 1 })
        .lean();

      for (const ball of missedBalls) {
        if (client.ws.readyState !== WebSocket.OPEN) {
          return;
        }
        if (ball.seq > client.lastSentSeq) {
          const sent = this.sendBallToClient(client, formatBallMessage(ball));
          if (!sent) return;
        }
      }
    }

    // Check if client disconnected or overflowed while replaying
    if (client.ws.readyState !== WebSocket.OPEN || client.state !== 'REPLAYING') {
      return;
    }

    // Synchronously drain buffered live events strictly > lastSentSeq (zero gaps, zero duplicates)
    const buffered = client.replayBuffer.sort((a, b) => a.seq - b.seq);
    client.replayBuffer = [];

    for (const msg of buffered) {
      if (msg.seq > client.lastSentSeq) {
        const sent = this.sendBallToClient(client, msg);
        if (!sent) return;
      }
    }

    // Atomically switch client into LIVE mode in the same synchronous turn
    client.state = 'LIVE';
  }

  /**
   * Publishes an already-persisted Ball document to all subscribers of its match.
   * Never blocks the simulator waiting for clients.
   */
  publishBall(ball) {
    const subscribers = this.matchSubscribers.get(ball.matchId);
    if (!subscribers || subscribers.size === 0) {
      return;
    }

    const message = formatBallMessage(ball);

    for (const client of subscribers) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        this.removeSubscriber(ball.matchId, client);
        continue;
      }

      if (client.state === 'REPLAYING') {
        if (client.replayBuffer.length >= this.maxReplayBuffer) {
          this.errorCount += 1;
          client.ws.close(1011, 'REPLAY_BUFFER_OVERFLOW');
          this.removeSubscriber(ball.matchId, client);
          continue;
        }
        client.replayBuffer.push(message);
      } else if (client.state === 'LIVE' && message.seq > client.lastSentSeq) {
        this.sendBallToClient(client, message);
      }
    }
  }

  /**
   * Broadcasts non-ball events (such as AI commentary updates or moderated chat messages)
   * separately from the ball sequence stream.
   */
  broadcastToMatch(matchId, payload) {
    const subscribers = this.matchSubscribers.get(matchId);
    if (!subscribers || subscribers.size === 0) {
      return 0;
    }

    const serialized = JSON.stringify(payload);
    let sentCount = 0;

    for (const client of subscribers) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        this.removeSubscriber(matchId, client);
        continue;
      }

      if (client.ws.bufferedAmount > this.maxBufferedBytes) {
        this.errorCount += 1;
        client.ws.close(1013, 'SLOW_CLIENT');
        this.removeSubscriber(matchId, client);
        continue;
      }

      try {
        client.ws.send(serialized);
        sentCount += 1;
      } catch {
        this.errorCount += 1;
        this.removeSubscriber(matchId, client);
      }
    }

    return sentCount;
  }

  publishChatMessage(chatDoc) {
    return this.broadcastToMatch(chatDoc.matchId, {
      type: 'CHAT_MESSAGE',
      matchId: chatDoc.matchId,
      message: {
        _id: chatDoc._id,
        matchId: chatDoc.matchId,
        userId: chatDoc.userId,
        userName: chatDoc.userName,
        userRole: chatDoc.userRole,
        message: chatDoc.message,
        createdAt:
          chatDoc.createdAt instanceof Date
            ? chatDoc.createdAt.toISOString()
            : chatDoc.createdAt,
      },
    });
  }

  sendBallToClient(client, message) {
    if (client.ws.readyState !== WebSocket.OPEN) {
      return false;
    }

    // Slow-client backpressure protection: close recoverably so client replays from lastSentSeq
    if (client.ws.bufferedAmount > this.maxBufferedBytes) {
      this.errorCount += 1;
      client.ws.close(1013, 'SLOW_CLIENT');
      this.removeSubscriber(client.matchId, client);
      return false;
    }

    try {
      client.ws.send(JSON.stringify(message));
      client.lastSentSeq = message.seq;
      return true;
    } catch {
      this.errorCount += 1;
      this.removeSubscriber(client.matchId, client);
      return false;
    }
  }

  safeSendJson(ws, payload) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        this.errorCount += 1;
      }
    }
  }

  handleClientMessage(client, rawData) {
    let parsed;
    try {
      parsed = JSON.parse(rawData.toString());
    } catch {
      this.errorCount += 1;
      this.safeSendJson(client.ws, {
        type: 'error',
        code: 'INVALID_FRAME',
        message: 'Malformed JSON message.',
      });
      return;
    }

    if (!parsed || typeof parsed !== 'object') {
      this.safeSendJson(client.ws, {
        type: 'error',
        code: 'INVALID_FRAME',
        message: 'Message must be a JSON object.',
      });
      return;
    }

    // Public WebSocket does not expose admin commands
    if (parsed.type === 'ping') {
      this.safeSendJson(client.ws, { type: 'pong', ts: new Date().toISOString() });
      return;
    }

    this.safeSendJson(client.ws, {
      type: 'error',
      code: 'UNSUPPORTED_EVENT',
      message: 'This WebSocket endpoint is read-only for live match updates.',
    });
  }

  addSubscriber(matchId, client) {
    if (!this.matchSubscribers.has(matchId)) {
      this.matchSubscribers.set(matchId, new Set());
    }
    this.matchSubscribers.get(matchId).add(client);
  }

  removeSubscriber(matchId, client) {
    const group = this.matchSubscribers.get(matchId);
    if (!group) return;
    group.delete(client);
    if (group.size === 0) {
      this.matchSubscribers.delete(matchId);
    }
  }

  runHeartbeat() {
    for (const [matchId, group] of this.matchSubscribers.entries()) {
      for (const client of group) {
        if (!client.isAlive) {
          this.removeSubscriber(matchId, client);
          client.ws.terminate();
          continue;
        }
        client.isAlive = false;
        try {
          client.ws.ping();
        } catch {
          this.removeSubscriber(matchId, client);
          client.ws.terminate();
        }
      }
    }
  }

  getStats() {
    let activeConnections = 0;
    const subscribersByMatch = {};

    for (const [matchId, group] of this.matchSubscribers.entries()) {
      subscribersByMatch[matchId] = group.size;
      activeConnections += group.size;
    }

    return {
      activeConnections,
      subscribersByMatch,
      errorCount: this.errorCount,
    };
  }

  close() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    if (this.wss) {
      for (const group of this.matchSubscribers.values()) {
        for (const client of group) {
          try {
            client.ws.close(1001, 'SERVER_SHUTDOWN');
          } catch {
            client.ws.terminate();
          }
        }
      }
      this.matchSubscribers.clear();
      this.wss.close();
      this.wss = null;
    }
  }
}

export const wsHub = new MatchWebSocketHub();
