# Krikbuzz Live — System Architecture

> **Status:** Planning & Architecture Only (awaiting approval before Phase 1)  
> **Match ID invariant:** `"demo"` (always live, looping continuously, ≥ 1 ball every 3 seconds)

---

## 1. System Overview & Architectural Principles

**Krikbuzz Live** is a modern, mobile-first, always-live cricket match centre powered by real-time WebSockets (`ws`), persistent MongoDB Atlas storage, and grounded AI commentary/Q&A via the Google Gemini API.

### Core Principles
1. **Single Source of Truth:** All live match state, ball events, scoring calculations, predictions, chat, and leaderboard standings live in MongoDB Atlas. The backend is authoritative; the frontend is a reactive consumer.
2. **Monotonic Event Log:** Every ball delivered in match `"demo"` gets a globally unique, strictly increasing integer sequence number (`seq`) stored in MongoDB. This enables deterministic ordering, replay, crash recovery, and gap-free reconnection catch-up.
3. **Never Hallucinate Cricket Stats:** Google Gemini is called exclusively from the backend and receives a strict, server-computed **Match Facts Packet** derived directly from MongoDB. AI is never allowed to compute or invent scores, averages, wickets, partnerships, or ball outcomes.
4. **Resilient Real-Time Loop:** The demo match engine runs continuously on the backend, delivers a ball every 3 seconds (configurable, clamped `<= 3000ms`), loops seamlessly into a new `cycleNumber` when a match concludes, and recovers cleanly from server restarts using persisted state.
5. **Clean Modular Architecture:** Clear separation between `client/` (React + Vite) and `server/` (Express + `ws` + Mongoose), with controllers, services, repositories/models, engine, and AI layers decoupled for maintainability and testing.

### Strict Technology Stack
| Layer | Technologies |
| --- | --- |
| **Frontend** | React.js, Vite, React Router, Axios, Tailwind CSS, Lucide React |
| **Backend** | Node.js, Express.js, WebSocket (`ws`), JWT (`jsonwebtoken`), `bcryptjs` |
| **Database** | MongoDB Atlas, Mongoose |
| **AI** | Google Gemini API (backend-only) |
| **Excluded** | Python, FastAPI, PostgreSQL, Supabase, Firebase, Socket.IO |

---

## 2. High-Level Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (React + Vite + Tailwind)"]
        UI["Mobile-First UI & Pages"]
        API_C["Axios REST Client"]
        WS_C["WebSocket Client (Auto-Reconnect + seq Sync)"]
        UI --> API_C
        UI --> WS_C
    end

    subgraph Server["Backend (Node.js + Express + ws)"]
        REST["Express REST API + RBAC Middleware"]
        WSS["ws WebSocket Server & Room Hub"]
        ENGINE["Demo Match Engine (3s Tick Loop)"]
        SCORER["Cricket Scoring Engine"]
        PRED["Prediction & Leaderboard Service"]
        CHAT["Fan Chat Service"]
        AI["Gemini AI Service (Grounded)"]
    end

    subgraph External["External Services"]
        MONGO[("MongoDB Atlas (Mongoose)")]
        GEMINI["Google Gemini API"]
    end

    API_C -->|HTTPS + JWT| REST
    WS_C -->|WSS + seq| WSS

    REST --> PRED
    REST --> CHAT
    REST --> AI
    REST --> MONGO

    ENGINE --> SCORER
    SCORER --> MONGO
    ENGINE --> WSS
    ENGINE --> PRED
    ENGINE -.->|Async Commentary| AI

    AI --> GEMINI
    AI --> MONGO
    WSS --> MONGO
    CHAT --> MONGO
    PRED --> MONGO
```

---

## 3. Folder Structure

```text
Cricket/
├── README.md
├── ARCHITECTURE.md
├── .gitignore
├── package.json                  # Optional root workspace scripts (dev, build, lint)
│
├── client/                       # Frontend (React + Vite + Tailwind CSS)
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── .env.example
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── index.css
│       ├── config/
│       │   └── env.js            # VITE_API_URL, VITE_WS_URL
│       ├── api/
│       │   ├── axiosClient.js    # Base instance, JWT header, 401 handler
│       │   ├── authApi.js
│       │   ├── matchApi.js
│       │   ├── predictionApi.js
│       │   ├── chatApi.js
│       │   ├── aiApi.js
│       │   └── adminApi.js
│       ├── context/
│       │   ├── AuthContext.jsx   # User session, role helpers (isAdmin, isFan)
│       │   └── MatchContext.jsx  # Live match state, balls by seq, WS lifecycle
│       ├── hooks/
│       │   ├── useWebSocket.js   # Connect, reconnect backoff, heartbeat, seq sync
│       │   ├── useLiveMatch.js
│       │   └── useDebounce.js
│       ├── components/
│       │   ├── layout/
│       │   │   ├── AppShell.jsx
│       │   │   ├── TopNav.jsx
│       │   │   └── BottomTabBar.jsx  # Mobile-first navigation
│       │   ├── match/
│       │   │   ├── ScoreHeader.jsx
│       │   │   ├── LiveIndicator.jsx
│       │   │   ├── CurrentOverStrip.jsx
│       │   │   ├── BallCommentaryFeed.jsx
│       │   │   ├── BattingTable.jsx
│       │   │   └── BowlingTable.jsx
│       │   ├── predictions/
│       │   │   ├── OverPredictionCard.jsx
│       │   │   └── PredictionHistory.jsx
│       │   ├── chat/
│       │   │   ├── FanChatPanel.jsx
│       │   │   └── ChatMessageItem.jsx
│       │   ├── ai/
│       │   │   ├── AskAiDrawer.jsx
│       │   │   └── AiBadge.jsx
│       │   ├── leaderboard/
│       │   │   └── LeaderboardTable.jsx
│       │   └── common/
│       │       ├── ProtectedRoute.jsx
│       │       ├── LoadingSpinner.jsx
│       │       ├── ErrorBanner.jsx
│       │       └── StatusPill.jsx
│       ├── pages/
│       │   ├── LiveMatchPage.jsx
│       │   ├── ScorecardPage.jsx
│       │   ├── PredictionsPage.jsx
│       │   ├── LeaderboardPage.jsx
│       │   ├── ChatPage.jsx
│       │   ├── AskAiPage.jsx
│       │   ├── LoginPage.jsx
│       │   ├── RegisterPage.jsx
│       │   └── AdminPage.jsx
│       └── utils/
│           ├── formatOvers.js
│           ├── formatTime.js
│           └── ballBadgeStyle.js
│
└── server/                       # Backend (Node.js + Express + ws + Mongoose)
    ├── package.json
    ├── .env.example
    └── src/
        ├── server.js             # HTTP + ws upgrade + MongoDB connect + Engine start
        ├── app.js                # Express app assembly & middleware
        ├── config/
        │   ├── env.js            # Validated env variables (fail fast on missing secrets)
        │   ├── db.js             # MongoDB Atlas connection & graceful shutdown
        │   └── gemini.js         # Google Gemini client initialization
        ├── constants/
        │   ├── roles.js          # FAN, ADMIN
        │   ├── matchConstants.js # MATCH_ID = "demo", ball outcomes, innings rules
        │   └── wsEvents.js       # Canonical WS event type constants
        ├── models/
        │   ├── User.js
        │   ├── Counter.js
        │   ├── Match.js
        │   ├── Ball.js
        │   ├── PlayerMatchStats.js
        │   ├── Prediction.js
        │   ├── ChatMessage.js
        │   └── AiLog.js
        ├── controllers/
        │   ├── authController.js
        │   ├── matchController.js
        │   ├── predictionController.js
        │   ├── leaderboardController.js
        │   ├── chatController.js
        │   ├── aiController.js
        │   └── adminController.js
        ├── routes/
        │   ├── index.js
        │   ├── authRoutes.js
        │   ├── matchRoutes.js
        │   ├── predictionRoutes.js
        │   ├── leaderboardRoutes.js
        │   ├── chatRoutes.js
        │   ├── aiRoutes.js
        │   └── adminRoutes.js
        ├── middleware/
        │   ├── authMiddleware.js     # verifyJWT, optionalAuth
        │   ├── roleMiddleware.js     # requireRole("ADMIN")
        │   ├── rateLimiter.js        # Simple in-memory sliding window limiter
        │   ├── validateRequest.js    # Payload validation helpers
        │   └── errorHandler.js       # Centralized error formatting
        ├── engine/
        │   ├── demoTeams.js          # Seeded fictional/demo squads & players
        │   ├── matchEngine.js        # Continuous 3s loop scheduler & recovery
        │   ├── cricketScorer.js      # Pure cricket rules & state transitions
        │   └── ballGenerator.js      # Weighted realistic delivery outcome generator
        ├── services/
        │   ├── sequenceService.js    # Atomic monotonic seq counter via MongoDB
        │   ├── matchService.js       # Match snapshot, catch-up, scorecard queries
        │   ├── predictionService.js  # Submission, locking, over settlement, points
        │   ├── leaderboardService.js # Persistent ranking aggregation
        │   ├── chatService.js        # Persistent chat & moderation
        │   ├── aiFactsBuilder.js     # Builds strict grounded Match Facts Packet
        │   └── aiService.js          # Gemini commentary & Q&A with guardrails
        ├── ws/
        │   ├── wsServer.js           # ws setup, auth handshake, ping/pong heartbeat
        │   ├── wsRegistry.js         # Subscribed clients per matchId
        │   └── wsHandlers.js         # Inbound SYNC_REQUEST, SUBSCRIBE, CHAT_SEND
        └── utils/
            ├── AppError.js
            ├── logger.js
            └── asyncHandler.js
```

---

## 4. Database Collection Design (MongoDB Atlas + Mongoose)

All documents use UTC timestamps (`createdAt`, `updatedAt`). The demo match always uses string identifier `matchId: "demo"`.

```mermaid
erDiagram
    USERS ||--o{ PREDICTIONS : submits
    USERS ||--o{ CHAT_MESSAGES : posts
    USERS ||--o{ AI_LOGS : asks
    MATCHES ||--o{ BALLS : records
    MATCHES ||--o{ PLAYER_MATCH_STATS : aggregates
    MATCHES ||--o{ PREDICTIONS : targets
    MATCHES ||--o{ CHAT_MESSAGES : hosts
    COUNTERS ||--|| MATCHES : sequences
```

### 4.1 `counters`
Atomic sequence generator guaranteeing strictly increasing, gap-safe `seq` numbers across restarts and match loops.

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | `String` | e.g., `"ball_seq:demo"` |
| `value` | `Number` | Last allocated integer sequence (starts at `0`) |

- **Atomic increment:** `Counter.findByIdAndUpdate("ball_seq:demo", { $inc: { value: 1 } }, { upsert: true, new: true })`.

### 4.2 `users`
Persistent user accounts with roles and cumulative leaderboard stats.

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `_id` | `ObjectId` | Primary key |
| `name` | `String` | Required, trimmed, 2–50 chars |
| `email` | `String` | Required, unique, lowercase |
| `passwordHash` | `String` | `bcryptjs` hash (`select: false`) |
| `role` | `String` | Enum: `"FAN"` \| `"ADMIN"`, default `"FAN"` |
| `totalPoints` | `Number` | Default `0`, indexed descending for fast leaderboard |
| `predictionsCount` | `Number` | Default `0` |
| `exactHits` | `Number` | Default `0` |
| `closeHits` | `Number` | Default `0` |
| `isBanned` | `Boolean` | Default `false` (admin moderation) |
| `createdAt` / `updatedAt` | `Date` | Mongoose timestamps |

- **Indexes:** `{ email: 1 }` (unique), `{ totalPoints: -1, exactHits: -1, createdAt: 1 }`.

### 4.3 `matches`
Stores the live state snapshot of `"demo"` so restarts and new clients can hydrate immediately.

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | `ObjectId` | Primary key |
| `matchId` | `String` | Unique, `"demo"` for the always-live demo match |
| `title` | `String` | e.g., `"Krikbuzz Super XI vs Strikers XI"` |
| `format` | `String` | `"T20_DEMO"` (configurable overs per innings, e.g., 5 or 10 or 20; default `5` overs for brisk looping, adjustable by admin) |
| `oversPerInnings` | `Number` | Default `5` |
| `status` | `String` | `"LIVE"` \| `"INNINGS_BREAK"` \| `"RESULT"` \| `"PAUSED"` |
| `cycleNumber` | `Number` | Increments each time the demo match loops (`1, 2, 3, ...`) |
| `lastSeq` | `Number` | Latest persisted ball `seq` for this match |
| `inningsNumber` | `Number` | `1` or `2` |
| `teams` | `Object` | `{ home: { id, name, shortName, players[] }, away: { id, name, shortName, players[] } }` |
| `innings` | `Array<Object>` | `[innings1Snapshot, innings2Snapshot]` (runs, wickets, legalBalls, extras, target, battingTeamId, bowlingTeamId, oversHistory[]) |
| `currentState` | `Object` | `{ strikerId, nonStrikerId, bowlerId, nextBatterIndex, overNumber, ballsInOver, thisOverRuns, thisOverEvents[], crr, rrr, requiredRuns, ballsRemaining }` |
| `lastResult` | `Object` | `{ winnerTeamId, summary, completedCycleNumber, completedAt }` |
| `config` | `Object` | `{ ballIntervalMs: 3000, breakDurationMs: 6000, resultDurationMs: 9000 }` |
| `updatedAt` | `Date` | Last state commit |

- **Indexes:** `{ matchId: 1 }` (unique).

### 4.4 `balls`
Append-only event log of every delivery ever bowled. Never deleted during match loops.

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | `ObjectId` | Primary key |
| `matchId` | `String` | `"demo"` |
| `seq` | `Number` | Globally unique increasing integer per `matchId` |
| `cycleNumber` | `Number` | Which loop cycle this ball belongs to |
| `inningsNumber` | `Number` | `1` or `2` |
| `over` | `Number` | 0-indexed over number (`0, 1, 2...`) |
| `ballInOver` | `Number` | Legal ball number after delivery (`1..6`, or stays same on illegal ball) |
| `displayOver` | `String` | e.g., `"2.4"` |
| `isLegal` | `Boolean` | `false` for wide / no-ball |
| `batterId` / `batterName` | `String` | Striker facing delivery |
| `bowlerId` / `bowlerName` | `String` | Bowler delivering ball |
| `runsOffBat` | `Number` | `0..6` |
| `extraType` | `String` | `"NONE"` \| `"WIDE"` \| `"NO_BALL"` \| `"BYE"` \| `"LEG_BYE"` |
| `extraRuns` | `Number` | Additional runs from extra |
| `totalRuns` | `Number` | `runsOffBat + extraRuns` |
| `isBoundary` | `Boolean` | `true` for 4 or 6 off bat |
| `isWicket` | `Boolean` | `true` if dismissal occurred |
| `wicket` | `Object\|null` | `{ type, dismissedPlayerId, dismissedPlayerName, creditedToBowler }` |
| `eventTag` | `String` | `"0"`, `"1"`, `"2"`, `"3"`, `"4"`, `"6"`, `"W"`, `"WD"`, `"NB"`, `"B"`, `"LB"` |
| `scoreAfterBall` | `Object` | `{ runs, wickets, legalBalls, displayOvers, crr, rrr }` |
| `commentary` | `String` | Immediate deterministic template commentary |
| `aiCommentary` | `String\|null` | Populated asynchronously by Gemini (if enabled & successful) |
| `aiCommentaryStatus` | `String` | `"PENDING"` \| `"READY"` \| `"SKIPPED"` \| `"FAILED"` |
| `deliveredAt` | `Date` | Server delivery timestamp |

- **Indexes:**
  - `{ matchId: 1, seq: 1 }` (**unique**)
  - `{ matchId: 1, cycleNumber: 1, inningsNumber: 1, over: 1 }`
  - `{ matchId: 1, deliveredAt: -1 }`

### 4.5 `playerMatchStats`
Per-cycle player batting and bowling statistics so scorecards and AI facts packets are fast, exact, and never computed on the client.

| Field | Type | Notes |
| --- | --- | --- |
| `matchId` | `String` | `"demo"` |
| `cycleNumber` | `Number` | Current/archived match cycle |
| `inningsNumber` | `Number` | `1` or `2` |
| `playerId` | `String` | Player identifier |
| `playerName` | `String` | Display name |
| `teamId` | `String` | Team identifier |
| `batting` | `Object` | `{ runs, balls, fours, sixes, isOut, dismissalText, strikeRate, order }` |
| `bowling` | `Object` | `{ legalBalls, maidens, runsConceded, wickets, wides, noBalls, economy }` |

- **Indexes:** `{ matchId: 1, cycleNumber: 1, inningsNumber: 1, playerId: 1 }` (unique).

### 4.6 `predictions` (Implemented in Phase 5)
Persistent fan predictions scoped strictly to `(userId, matchId, cycleId, predictionType)`.

| Field | Type | Notes |
| --- | --- | --- |
| `userId` | `ObjectId` | Ref `User` (always derived from JWT `req.user._id`) |
| `matchId` | `String` | `"demo"` |
| `cycleId` | `String` | Exact match cycle (e.g., `"demo-cycle-1"`) |
| `predictionType` | `String` | `"MATCH_WINNER"` \| `"FIRST_INNINGS_WINNER"` \| `"TOTAL_RUNS_RANGE"` \| `"TOTAL_WICKETS_RANGE"` |
| `predictionValue` | `String` | Validated against server-side allowed options |
| `pointsAwarded` | `Number` | Default `0` |
| `status` | `String` | `"OPEN"` \| `"LOCKED"` \| `"EVALUATED"` |
| `isCorrect` | `Boolean\|null` | Set upon evaluation |
| `actualResult` | `String\|null` | Authoritative persisted outcome |
| `lockedAt` | `Date\|null` | Timestamp when server locked the prediction |
| `evaluatedAt` | `Date\|null` | Timestamp when server evaluated the prediction |
| `createdAt` / `updatedAt` | `Date` | Mongoose timestamps |

- **Indexes:**
  - `{ userId: 1, matchId: 1, cycleId: 1, predictionType: 1 }` (**unique**)
  - `{ matchId: 1, cycleId: 1, predictionType: 1, status: 1 }`
  - `{ userId: 1, createdAt: -1 }`
  - `{ status: 1, userId: 1 }`

**Locking & Scoring (`server/services/predictionService.js`):**
- `MATCH_WINNER` (20 pts) — locks when Innings 2 begins.
- `FIRST_INNINGS_WINNER` (15 pts) — locks after 10.0 overs (60 legal balls) of Innings 1.
- `TOTAL_RUNS_RANGE` (15 pts) — locks after 5.0 overs (30 legal balls) of Innings 1.
- `TOTAL_WICKETS_RANGE` (10 pts) — locks after 5.0 overs (30 legal balls) of Innings 1.
- Atomic evaluation (`findOneAndUpdate` matching `status: { $ne: "EVALUATED" }`) ensures points are never awarded twice.
- Leaderboard uses MongoDB aggregation strictly over `status: "EVALUATED"` predictions joined with `users`, sorted by `totalPoints DESC`, `correctPredictions DESC`, `accuracy DESC`, `username ASC`, `userId ASC`.

### 4.7 `chatMessages`
Persistent fan chat tied to the match.

| Field | Type | Notes |
| --- | --- | --- |
| `matchId` | `String` | `"demo"` |
| `userId` | `ObjectId` | Ref `User` |
| `userName` | `String` | Denormalized for fast display |
| `userRole` | `String` | `"FAN"` \| `"ADMIN"` |
| `message` | `String` | 1–300 chars, sanitized text |
| `isDeleted` | `Boolean` | Soft-delete for admin moderation |
| `deletedBy` | `ObjectId\|null` | Admin who removed the message |
| `createdAt` | `Date` | Indexed descending |

- **Indexes:** `{ matchId: 1, createdAt: -1 }`.

### 4.8 `aiLogs`
Audit trail for Gemini usage, latency, grounding facts hash, and error monitoring.

| Field | Type | Notes |
| --- | --- | --- |
| `matchId` | `String` | `"demo"` |
| `type` | `String` | `"COMMENTARY"` \| `"QA"` |
| `userId` | `ObjectId\|null` | Populated for `"QA"` |
| `ballSeq` | `Number\|null` | Populated for `"COMMENTARY"` |
| `prompt` | `String` | User question or event summary |
| `response` | `String` | Returned AI text |
| `grounded` | `Boolean` | Whether response passed guardrail checks |
| `model` | `String` | Gemini model name |
| `status` | `String` | `"SUCCESS"` \| `"FALLBACK"` \| `"ERROR"` |
| `latencyMs` | `Number` | Round-trip latency |
| `createdAt` | `Date` | Timestamp |

- **Indexes:** `{ createdAt: -1 }`, `{ type: 1, ballSeq: 1 }`.

---

## 5. API Endpoint Plan

Base prefix: `/api/v1`

### Standard Response Envelope
```json
{
  "success": true,
  "data": {},
  "message": "Optional message",
  "meta": {}
}
```
Errors return `{ "success": false, "error": { "code": "ERROR_CODE", "message": "Human readable detail" } }`.

### 5.1 Health & Auth
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Server, MongoDB, and engine liveness status |
| `POST` | `/auth/register` | Public | Create `FAN` account (`name`, `email`, `password`), return JWT + user |
| `POST` | `/auth/login` | Public | Authenticate with email/password, return JWT + user |
| `GET` | `/auth/me` | `FAN`/`ADMIN` | Return current authenticated user profile & prediction stats |

### 5.2 Match, Balls & Scorecard
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/matches/:matchId` | Public | Current match snapshot (`matchId = "demo"`) including `lastSeq`, teams, current innings, and recent balls |
| `GET` | `/matches/:matchId/balls` | Public | Fetch balls. Query params: `afterSeq` (catch-up), `beforeSeq` (pagination), `limit` (default `30`, max `200`), `cycleNumber` |
| `GET` | `/matches/:matchId/scorecard` | Public | Full batting & bowling scorecard from `playerMatchStats` (optional `cycleNumber`) |
| `GET` | `/matches/:matchId/cycles` | Public | List recent completed match cycles and summaries |

### 5.3 Predictions & Leaderboard
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/matches/:matchId/predictions` | `FAN`/`ADMIN` | Submit prediction `{ targetOver, predictedRuns }` for an upcoming open over |
| `GET` | `/matches/:matchId/predictions/me` | `FAN`/`ADMIN` | Logged-in user's predictions & outcomes (filterable by `cycleNumber`) |
| `GET` | `/leaderboard` | Public | Persistent leaderboard sorted by `totalPoints` desc (`limit`, `page`). Includes current user rank if JWT supplied |

### 5.4 Fan Chat
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/matches/:matchId/chat` | Public | Recent non-deleted messages (`before`, `limit` default `50`) |
| `POST` | `/matches/:matchId/chat` | `FAN`/`ADMIN` | Persist a new chat message and broadcast over WebSocket |

### 5.5 AI (Backend-only Google Gemini)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/matches/:matchId/ai/ask` | `FAN`/`ADMIN` | Ask a question about the ongoing match; rate-limited; grounded strictly in MongoDB facts |
| `GET` | `/matches/:matchId/ai/history` | `FAN`/`ADMIN` | User's recent Q&A interactions for this match |

### 5.6 Admin Controls
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/admin/match/:matchId/pause` | `ADMIN` | Pause demo match ball loop |
| `POST` | `/admin/match/:matchId/resume` | `ADMIN` | Resume demo match ball loop |
| `PATCH` | `/admin/match/:matchId/config` | `ADMIN` | Update `ballIntervalMs` (clamped `1000..3000`), `oversPerInnings` |
| `POST` | `/admin/match/:matchId/restart-cycle` | `ADMIN` | Gracefully conclude current cycle and start next cycle with continuing `seq` |
| `DELETE` | `/admin/chat/:messageId` | `ADMIN` | Soft-delete a chat message and broadcast `CHAT_DELETED` |
| `PATCH` | `/admin/users/:userId/ban` | `ADMIN` | Toggle `isBanned` flag |
| `GET` | `/admin/stats` | `ADMIN` | Operational metrics: WS clients, lastSeq, Gemini latency/error counts |

---

## 6. WebSocket Event Design (`ws` Package)

- **Endpoint:** `ws(s)://<host>/ws?matchId=demo&lastSeq=<optional>&token=<optionalJWT>`
- **Why `ws` directly?** Zero framework overhead, strict adherence to requirements, clean JSON envelope `{ type, matchId, seq?, ts, payload }`.
- **Heartbeat:** Server sends WS `ping` every `25s`; terminates dead sockets that fail to `pong`.
- **Auth:** Optional on connect so anonymous fans can watch live balls and chat read-only; required (`token` in query or `AUTH` message) to send chat or receive personal prediction settlement alerts.

### 6.1 Client → Server Events
| Event `type` | Payload | Purpose |
| --- | --- | --- |
| `SYNC_REQUEST` | `{ matchId: "demo", lastSeq: 142 }` | Request all balls with `seq > lastSeq` |
| `CHAT_SEND` | `{ matchId: "demo", message: "What a six!" }` | Authenticated user sends chat message (also available via REST) |
| `PING` | `{}` | Optional app-level latency check |

### 6.2 Server → Client Events
| Event `type` | `seq` Included | Payload Summary |
| --- | --- | --- |
| `MATCH_SNAPSHOT` | `lastSeq` | Full current match state + last 12 balls (sent on initial connect or when client is >200 balls behind) |
| `BALL_DELIVERED` | `ball.seq` | Complete new `Ball` document + updated compact `matchSummary` |
| `BALL_COMMENTARY_UPDATED` | `ball.seq` | `{ seq, aiCommentary, aiCommentaryStatus }` when Gemini finishes async enrichment |
| `OVER_COMPLETE` | `lastSeq` | Over summary + settled prediction counts |
| `PREDICTION_SETTLED` | — | Targeted message to owning user(s) `{ predictionId, targetOver, actualRuns, pointsAwarded, outcome }` |
| `INNINGS_CHANGE` | `lastSeq` | Innings 1 summary, target set, innings break countdown |
| `MATCH_COMPLETE` | `lastSeq` | Match result summary + next cycle countdown |
| `NEW_CYCLE_STARTED` | `lastSeq` | New `cycleNumber` started with fresh teams/lineups while keeping `matchId: "demo"` |
| `MATCH_STATUS_CHANGED` | `lastSeq` | `{ status: "PAUSED" \| "LIVE", config }` |
| `SYNC_COMPLETE` | `lastSeq` | Sent after catch-up batch `{ fromSeq, toSeq, count, truncated }` |
| `CHAT_MESSAGE` | — | Newly persisted `ChatMessage` |
| `CHAT_DELETED` | — | `{ messageId }` for live removal from clients |
| `LEADERBOARD_UPDATED` | — | Top 10 compact snapshot pushed after over settlement |
| `ERROR` | — | `{ code, message }` (e.g., rate limit, invalid auth) |

### 6.3 Reconnection & Atomic Replay-to-Live Handoff (Implemented in Phase 4)

```mermaid
sequenceDiagram
    participant C as Client (since = 100)
    participant WS as MatchWebSocketHub (ws)
    participant DB as MongoDB (balls & matches)

    Note over C: Network drops while seq 101..104 are bowled
    C->>WS: Connect /ws?matchId=demo&since=100
    WS->>WS: Register client in REPLAYING state (buffer live balls)
    WS->>DB: Capture highWaterSeq (latest Ball.seq = 104)
    WS->>DB: Ball.find({ matchId, seq: { $gt: 100, $lte: 104 } }).sort({ seq: 1 })
    DB-->>WS: [101, 102, 103, 104]
    WS-->>C: Send replayed balls 101..104 (update lastSentSeq = 104)
    Note over WS: Synchronously drain replayBuffer (seq > 104), deduplicate
    WS->>WS: Switch client.state = LIVE
    WS-->>C: Continue live ball broadcasts (seq 105, 106, ...)
```

**Guarantees (`server/websocket/wsHub.js`):**
- **Broadcast only after persistence:** `matchSimulator` invokes `wsHub.publishBall(ball)` only after both `Ball.create()` and `Match.findOneAndUpdate()` succeed.
- **No lost balls during replay:** Because the socket is registered in `REPLAYING` state *before* querying MongoDB, any ball published concurrently is appended to `client.replayBuffer` and drained synchronously right after historical replay finishes.
- **No silent drops:** Bounded replay buffer (`1000` events); overflow closes recoverably with `1011 REPLAY_BUFFER_OVERFLOW`. Slow clients (`bufferedAmount > 1MB`) close recoverably with `1013 SLOW_CLIENT` so they reconnect from `lastSentSeq`.
- **Heartbeat & safety:** Ping/pong sweep every `25s`, invalid frames return structured error JSON, admin actions are never exposed over WebSocket.
- **Frontend (`client/` — updated in Phase 7):**
  - `ToastContext` provides accessible, auto-dismissing notifications across auth, predictions, and navigation actions.
  - `MainLayout` provides desktop top navigation with active `NavLink` highlights and a mobile-first fixed bottom tab bar (`Live`, `Predict`, `Leaders`, `Profile`/`Login`) with zero horizontal overflow down to `360px`.
  - `HomePage` integrates the live scoreboard (score, overs, CRR, chase target/need/RRR, previous innings, previous cycle result, striker/non-striker/bowler, last-6 strip), ball-by-ball feed with distinct AI commentary states (`PENDING`, `GENERATED`, `UNAVAILABLE`), `AskAiPanel`, and `FanChatPanel` (own-message styling + live WS indicator).
  - `LoginPage` and `SignupPage` include accessible password visibility toggles, client-side validation, loading states, and toast feedback.
  - `useLiveMatch.js` deduplicates via a `Set` of seen `seq` values, applies each ball exactly once, refreshes the authoritative scoreboard automatically on `cycleId` or `innings` change, handles `commentary` and `CHAT_MESSAGE` events separately from `ball` events, and reconnects with exponential backoff passing `since=<lastSeq>`.
- **Scaling note:** Single-node `ws` hub handles 50+ simultaneous clients cleanly; multi-instance horizontal scaling (e.g., Redis Pub/Sub) is deferred until required.

---

## 7. Cricket Scoring Logic Design

The scoring engine (`server/src/engine/cricketScorer.js`) is designed as a **pure, deterministic state-transition function**: `(matchState, deliveryOutcome) => { nextState, ballEvent, statsDeltas, transitions }`.

### 7.1 Delivery Outcome Types
| Outcome | Legal Ball? | Runs to Batter | Runs to Team | Wicket? | Strike Rotation |
| --- | --- | --- | --- | --- | --- |
| Dot (`0`) | Yes | `0` | `0` | No | No |
| Runs (`1, 2, 3`) | Yes | `1, 2, 3` | `1, 2, 3` | No | Odd runs swap strike |
| Four (`4`) | Yes | `4` | `4` | No | No |
| Six (`6`) | Yes | `6` | `6` | No | No |
| Wide (`WD`) | No | `0` | `1 + additional` | No (stumping rare/omitted in demo v1) | Only if additional odd runs |
| No-Ball (`NB`) | No | `runsOffBat` | `1 + runsOffBat` | Run-out only | Odd `runsOffBat` swap strike |
| Bye / Leg-Bye (`B`/`LB`) | Yes | `0` | `extraRuns` | No | Odd `extraRuns` swap strike |
| Wicket (`W`) | Yes | `0` | `0` | Yes | New batter takes striker end (unless end of over) |

### 7.2 Wicket & Stats Rules
- **Dismissal types:** `BOWLED`, `CAUGHT`, `LBW`, `RUN_OUT`, `STUMPED`.
- **Bowler wicket credit:** Credited for all except `RUN_OUT`.
- **Ball faced by batter:** Incremented on legal balls and no-balls (not wides).
- **Runs conceded by bowler:** `runsOffBat + wideRuns + noBallRuns` (excludes byes/leg-byes).
- **Maiden over:** Completed 6 legal balls in an over with `0` runs charged to the bowler.
- **Over completion:** When `ballsInOver === 6`:
  1. Swap striker and non-striker.
  2. Increment `overNumber`, reset `ballsInOver = 0`.
  3. Rotate bowler (must not bowl consecutive overs).
  4. Trigger **Over Prediction Settlement** for the just-completed over.
- **Rates & Formulas:**
  - `displayOvers = "${Math.floor(legalBalls / 6)}.${legalBalls % 6}"`
  - `CRR = legalBalls > 0 ? (runs / (legalBalls / 6)).toFixed(2) : "0.00"`
  - `requiredRuns = Math.max(0, target - runs)`
  - `ballsRemaining = Math.max(0, oversPerInnings * 6 - legalBalls)`
  - `RRR = ballsRemaining > 0 ? (requiredRuns / (ballsRemaining / 6)).toFixed(2) : "0.00"`
- **Innings end conditions:** `wickets === 10` OR `legalBalls === oversPerInnings * 6` OR (in innings 2) `runs >= target`.

### 7.3 Continuous Match Loop & Crash Recovery (Implemented in Phase 3)
```text
Innings 1 (Team A bats) ──► Innings 2 (Team B chases target) ──► New Cycle (cycleNumber + 1, new cycleId, teams swapped)
```
- **Singleton Simulator:** `server/simulator/matchSimulator.js` exposes a single `matchSimulator` instance with a `running` guard to prevent duplicate loops within a process.
- **Serialized Execution:** Every automatic tick and manual `POST /api/matches/:id/simulate` call passes through an internal async promise chain (`enqueue`), preventing concurrent deliveries from corrupting match state.
- **Atomic Sequence Allocation:** `server/services/sequenceService.js` uses `Counter.findByIdAndUpdate("ball_seq:demo", { $inc: { value: 1 } }, { upsert: true, new: true })`. It never derives `seq` from document counts.
- **Unique Index Enforcement:** `Ball` enforces a unique compound index on `{ matchId: 1, seq: 1 }`.
- **Restart Continuity:** On startup, `initializeDemoMatch()` ensures `matchId: "demo"` exists without duplicates and runs `ensureSeqFloor("demo")` (`$max` against the highest persisted `Ball.seq`) before starting the chained `setTimeout` loop (`<= 3000ms`).
- **Historical Data:** Historical deliveries are never deleted when a new `cycleId` begins. Every ball stores `matchId`, `cycleId`, `innings`, and globally increasing `seq`.

---

## 8. Authentication & Authorization Design

> **Implemented in Phase 2**

### 8.1 User Model & Role Consistency
- `User` stores: `name`, `email` (unique, lowercase), `password` (`bcryptjs` hash, `select: false`, stripped in `toJSON`), `role` (`"fan"` \| `"admin"`, default `"fan"`), `isActive` (default `true`), leaderboard stats, and `timestamps`.
- Public signup (`POST /api/auth/signup`) **always** assigns `role: "fan"` and ignores any client-supplied `role` field.

### 8.2 Password & Token Strategy
- **Passwords:** Hashed using `bcryptjs` (salt rounds `10`). Never returned in API responses.
- **JWT:** Signed with `HS256` using `process.env.JWT_SECRET`.
  - Payload: `{ sub: userId, role: "fan" | "admin" }`.
  - Expiration: `JWT_EXPIRES_IN` (default `"7d"`).
  - Transport: `Authorization: Bearer <token>` header for REST (stored in `localStorage` on the frontend and attached automatically by Axios interceptors; cleared on `401` responses).
- **Initial Admin Bootstrap:** Created only via `npm run bootstrap:admin --prefix server` (`server/scripts/bootstrapAdmin.js`), reading `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` from `server/.env`. Refuses to create a second admin if one already exists.

### 8.3 Auth Flow
```mermaid
sequenceDiagram
    participant U as React Client (AuthContext)
    participant A as Axios Interceptors
    participant S as Express API
    participant DB as MongoDB Atlas

    U->>S: POST /api/auth/signup or /api/auth/login
    S->>DB: Create/Lookup user & verify bcrypt password
    DB-->>S: User document
    S-->>U: { token (JWT), user: { _id, name, email, role } }
    U->>U: Save token in localStorage
    U->>A: GET /api/auth/me (or protected API)
    A->>S: Request + Authorization: Bearer <token>
    S->>S: protect middleware verifies JWT & isActive
    S->>S: authorize(...roles) enforces RBAC (403 on mismatch)
    S-->>U: Protected data or 401/403
    Note over A: On 401 (non-login), clear token & redirect to /login
```

### 8.4 Implemented Phase 2 Routes & Guards
- **Backend APIs:**
  - `POST /api/auth/signup` (`201`, `400`, `409`)
  - `POST /api/auth/login` (`200`, `400`, `401`)
  - `GET /api/auth/me` (`protect` → `200`, `401`)
  - `GET /api/fan/status` (`protect`, `authorize('fan', 'admin')`)
  - `GET /api/admin/status` (`protect`, `authorize('admin')` → `200`, `403`)
- **Frontend Routes:**
  - `/` (public), `/login`, `/signup`
  - `/dashboard` (`ProtectedRoute` → unauthenticated redirected to `/login`)
  - `/admin` (`AdminRoute` → unauthenticated to `/login`, `fan` redirected to `/dashboard`)

### 8.5 Role-Based Access Control (RBAC) Matrix
| Capability | Guest (No JWT) | `fan` | `admin` |
| --- | :---: | :---: | :---: |
| View homepage & health | ✅ | ✅ | ✅ |
| Register / Login | ✅ | — | — |
| Access `/dashboard` & fan APIs | ❌ | ✅ | ✅ |
| Access `/admin` & admin-only APIs | ❌ | ❌ (`403`) | ✅ |
| Pause / resume / configure demo match *(Phase 3+)* | ❌ | ❌ | ✅ |
| Moderate chat / ban users *(Phase 3+)* | ❌ | ❌ | ✅ |

### 8.6 Security Baseline
- Strict CORS origin allowlist (`CLIENT_URL` / `FRONTEND_URL`).
- Security headers via `helmet`.
- API rate limiting via `express-rate-limit`.
- Request validation via `express-validator` returning `400` on invalid input.
- Inactive users rejected with `401` even with an otherwise valid JWT.
- All secrets (`MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `ADMIN_PASSWORD`) strictly backend-only.

---

## 9. AI Integration & Chat Moderation Design (Implemented in Phase 6)

### 9.1 Strict Backend-Only Gemini Integration
- Implemented via `server/services/geminiClient.js` using `@google/genai` (default model `gemini-2.5-flash`).
- `GEMINI_API_KEY` exists exclusively in `server/.env`. Every call has an explicit timeout (`GEMINI_TIMEOUT_MS`, default `8000ms`; `5000ms` for chat moderation).
- Supports deterministic mock injection (`setGeminiGenerator`) for automated tests.

### 9.2 Grounded Match Facts & AI Workflows (`server/services/aiService.js`)
- `buildMatchContext(matchId)` computes authoritative stats directly from MongoDB (`Match` + `Ball`): score, wickets, overs, CRR, RRR, runsRequired, ballsRemaining, wicketsRemaining, topBatters, topBowlers, momentum, and last 12 balls.
- **Ball-by-ball commentary (`generateBallCommentary`):**
  - Fired asynchronously (`setImmediate`) *after* MongoDB persistence & WS ball broadcast — never blocks the simulator.
  - Uses atomic claim `commentaryStatus: { $in: ['NONE', 'FAILED'] } -> 'PENDING'` to prevent duplicate Gemini calls.
  - Persists `commentary`, `commentaryStatus`, and `commentaryGeneratedAt`, then emits `{ type: 'commentary', matchId, seq, commentary, commentaryStatus }`.
- **Match insights (`getMatchInsights`):** Returns computed metrics + optional grounded Gemini summary.
- **Match Q&A (`POST /api/ai/ask`):** Rate-limited (15/min), JWT-protected, validated (`2–300` chars). System prompt strictly forbids inventing statistics and instructs Gemini to respond `"That information is not available in the current live match data."` when unavailable.

### 9.3 Persistent Fan Chat & Moderation (`server/services/chatModerationService.js`)
- Uses the existing `wsHub` via `broadcastToMatch` / `publishChatMessage` (`{ type: 'CHAT_MESSAGE', matchId, message }`) — separate from the ball sequence stream.
- **Two-stage moderation before broadcast:**
  1. Deterministic rule-based filter (empty/length, severe abuse/threats, spam/promo patterns) always executes.
  2. Gemini JSON moderation (`{ allowed, reason }`) runs when configured with a `5s` timeout.
- **Fallback policy:** On missing API key, timeout, or error, falls back safely to the rule-based result (`moderationSource: 'FALLBACK'`).
- Rejected messages are stored with `moderationStatus: 'REJECTED'` and `moderationReason`, returning HTTP `422`, and are **never broadcast**.

---

## 10. Development Phase Checklist

> Do **not** begin Phase 1 until architecture is approved.

- [x] **Phase 0: Planning & Architecture**
  - [x] Inspect empty workspace folder
  - [x] Create `ARCHITECTURE.md` and `README.md`
  - [ ] User approval received

- [ ] **Phase 1: Backend Foundation & Database**
  - [ ] Initialize `server/` with Express, Mongoose, `ws`, `jsonwebtoken`, `bcryptjs`, `cors`, `dotenv`
  - [ ] Create `server/.env.example`, config loader, and MongoDB Atlas connection
  - [ ] Implement all Mongoose models (`Counter`, `User`, `Match`, `Ball`, `PlayerMatchStats`, `Prediction`, `ChatMessage`, `AiLog`)
  - [ ] Build `/api/v1/health`, auth routes (`/register`, `/login`, `/me`), RBAC middleware, and optional admin seed

- [ ] **Phase 2: Live Cricket Engine & WebSocket (`ws`)**
  - [ ] Implement pure `cricketScorer.js`, `ballGenerator.js`, `demoTeams.js`, and atomic `sequenceService.js`
  - [ ] Build continuous `matchEngine.js` (matchId `"demo"`, ≤ 3s tick, auto-looping cycles, restart recovery)
  - [ ] Build `ws` server with heartbeat, broadcast hub, and `SYNC_REQUEST` missed-ball catch-up
  - [ ] Build match REST endpoints (`/matches/demo`, `/balls`, `/scorecard`, `/cycles`)
  - [ ] Verify monotonic `seq`, MongoDB persistence, and reconnect catch-up

- [ ] **Phase 3: Predictions, Leaderboard & Persistent Fan Chat**
  - [ ] Implement `predictionService.js` (submit, over lock, auto-settlement, points rubric)
  - [ ] Implement `leaderboardService.js` & REST endpoint
  - [ ] Implement `chatService.js` with REST + WebSocket broadcast & admin soft-delete
  - [ ] Emit `PREDICTION_SETTLED` and `LEADERBOARD_UPDATED` events

- [ ] **Phase 4: Grounded Google Gemini AI Integration**
  - [ ] Implement `aiFactsBuilder.js` (strict MongoDB facts packet)
  - [ ] Implement `aiService.js` (async ball commentary + `/ai/ask` Q&A) with zero-hallucination prompt & fallbacks
  - [ ] Add `aiLogs` persistence and per-user rate limiting

- [ ] **Phase 5: Admin Controls & Hardening**
  - [ ] Implement `/admin/*` endpoints (pause/resume, config interval, restart cycle, moderate chat, ban user, stats)
  - [ ] Add centralized error handling, input validation, and security headers

- [ ] **Phase 6: Frontend Foundation (React + Vite + Tailwind)**
  - [ ] Initialize `client/` with React, Vite, React Router, Axios, Tailwind CSS, Lucide React
  - [ ] Build `AppShell`, mobile-first `TopNav` + `BottomTabBar`, `AuthContext`, and `MatchContext`
  - [ ] Build `useWebSocket` hook with auto-reconnect, exponential backoff, `lastSeq` catch-up, and `seq` deduplication

- [ ] **Phase 7: Frontend Feature Pages**
  - [ ] Live Match Centre (score header, current over strip, ball-by-ball feed with AI badge)
  - [ ] Scorecard page (batting & bowling tables)
  - [ ] Predictions page & persistent Leaderboard page
  - [ ] Fan Chat panel/page
  - [ ] Ask AI page/drawer
  - [ ] Auth pages (`Login`, `Register`) and `Admin` dashboard (role-guarded)

- [ ] **Phase 8: End-to-End Verification & Polish**
  - [ ] Verify 3s continuous live ball loop and match cycle rollover
  - [ ] Verify disconnect/reconnect missed-ball catch-up with zero gaps or duplicates
  - [ ] Verify predictions settle persistently and update leaderboard across restarts
  - [ ] Verify AI strictly refuses to invent unavailable cricket stats
  - [ ] Mobile responsiveness check & documentation finalization
