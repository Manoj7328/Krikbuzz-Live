# Krikbuzz Live

A modern, mobile-first **always-live cricket match centre with AI**, real-time WebSocket updates (`ws`) with atomic reconnection replay, persistent over/match predictions, MongoDB-aggregated leaderboards, moderated fan chat, and grounded Google Gemini commentary & Q&A.

> **Status:** All 8 phases implemented, audited, and locally verified. Ready for GitHub push & cloud deployment.  
> **Architecture:** See [ARCHITECTURE.md](./ARCHITECTURE.md).  
> **Public Deployment URL:** *(pending deployment — add your Render/Railway URL after deploy)*  
> **GitHub Repository URL:** *(pending repo creation — must be created after December 21, 2026)*

---

## What You Built *(Submission Summary — 3 Lines)*
Built Krikbuzz Live, a full-stack live cricket match centre using React, Vite, Tailwind CSS, Node.js, Express, MongoDB Atlas, WebSockets (`ws`), and Google Gemini (`@google/genai`).
Features an always-live looping demo match with atomic monotonic ball sequencing, race-free reconnection replay, JWT/RBAC authentication, locked predictions, and an aggregated leaderboard.
Includes backend-only Gemini live commentary, grounded match Q&A that never invents stats, and moderated real-time fan chat with safe rule-based fallbacks.

---

## Problem Statement
Sports fans watching live matches need instant, gap-free ball-by-ball updates even across flaky mobile networks, along with interactive engagement (predictions, rankings, live chat) and trustworthy match insights that never hallucinate statistics.

## Key Features
- **Always-Live Demo Match (`matchId: "demo"`):** Continuous T20 simulator (`Chennai Super Kings vs Mumbai Indians`) delivering 1 ball every ≤ 3 seconds, looping across innings and cycles while preserving historical balls and strictly increasing `seq`.
- **Atomic WebSocket (`ws`) Streaming & Replay:** Live ball updates broadcast only after MongoDB persistence; reconnecting clients pass `since=<lastSeq>` to receive every missed ball via a race-free `REPLAYING -> LIVE` buffer handoff.
- **JWT Auth & RBAC:** Secure `bcryptjs` password hashing, `fan` and `admin` roles, protected routes, and single-admin bootstrap script.
- **Predictions & Leaderboard:** Server-locked predictions (`MATCH_WINNER`, `FIRST_INNINGS_WINNER`, `TOTAL_RUNS_RANGE`, `TOTAL_WICKETS_RANGE`), cycle-isolated atomic evaluation, and deterministic MongoDB aggregation leaderboard.
- **Grounded Gemini AI (Backend-Only):** Async ball-by-ball commentary, match insights, and `POST /api/ai/ask` Q&A grounded strictly in persisted MongoDB facts (`gemini-2.5-flash` default). Gracefully reports unavailable when no key is configured.
- **Moderated Fan Chat:** Persistent MongoDB chat with two-stage server-side moderation (rule-based baseline + Gemini JSON moderation with `5s` timeout fallback) broadcast over the existing `/ws` hub.
- **Mobile-First Responsive UI:** Dark cricket theme with green accents, desktop header navigation, mobile bottom tab bar, toast notifications, and password visibility toggles.

---

## Technology Stack (Strict)
| Layer | Technologies |
| --- | --- |
| **Frontend** | React.js, Vite, React Router, Axios, Tailwind CSS, Lucide React |
| **Backend** | Node.js, Express.js, WebSocket (`ws`), JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `express-rate-limit`, `express-validator` |
| **Database** | MongoDB Atlas, Mongoose |
| **AI** | Google Gemini API (`@google/genai`, backend-only) |

---

## Setup & Local Development

### Prerequisites
- Node.js `>= 20`
- MongoDB Atlas cluster connection string
- *(Optional)* Google Gemini API key

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Create `server/.env` from [.env.example](./.env.example):
```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/krikbuzz_live
JWT_SECRET=<min-32-char-random-secret>
JWT_EXPIRES_IN=7d
GEMINI_API_KEY=<optional-google-gemini-api-key>
GEMINI_MODEL=gemini-2.5-flash
GEMINI_TIMEOUT_MS=8000
DEMO_BALL_INTERVAL_MS=3000
ADMIN_NAME=Krikbuzz Admin
ADMIN_EMAIL=<optional-bootstrap-admin-email>
ADMIN_PASSWORD=<optional-bootstrap-admin-password>
```
*(Note: `FRONTEND_URL` is also supported as an alias for `CLIENT_URL`.)*

### 3. Bootstrap Initial Admin (Optional)
```bash
npm run bootstrap:admin --prefix server
```

### 4. Run Locally
```bash
npm run dev:server   # Backend on http://localhost:5000 (API + /ws + simulator)
npm run dev:client   # Frontend on http://localhost:5173
```

### 5. Production Build & Single-Origin Start
```bash
npm run build
NODE_ENV=production npm start
```
In production, Express serves `client/dist` on the same origin with SPA fallback for client routes (`/`, `/predictions`, `/leaderboard`, `/login`, `/signup`, `/dashboard`, `/admin`) while preserving `/api/*` and `/ws`.

---

## API Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check (`{ "status": "ok" }`) |
| `POST` | `/api/auth/signup` | Public | Register a new `fan` user (`201`) |
| `POST` | `/api/auth/login` | Public | Login and receive JWT (`200`) |
| `GET` | `/api/auth/me` | Bearer JWT | Authenticated user profile (`200`) |
| `GET` | `/api/fan/status` | `fan` / `admin` | Protected fan access check |
| `GET` | `/api/admin/status` | `admin` only | Protected admin overview & user counts |
| `GET` | `/api/matches` | Public | List available matches including `demo` |
| `GET` | `/api/matches/:id` | Public | Current match scoreboard & `lastSixDeliveries` |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | All balls with `seq > since` sorted ascending |
| `POST` | `/api/matches/:id/simulate` | `admin` only | Manually trigger one delivery (`201`) |
| `POST` | `/api/predictions` | Bearer JWT | Submit prediction for active cycle |
| `GET` | `/api/predictions/my` | Bearer JWT | User's prediction history & accuracy |
| `GET` | `/api/predictions/match/:matchId` | Bearer JWT | Active cycle options, lock states & user picks |
| `GET` | `/api/predictions/leaderboard` | Public | Aggregated persistent leaderboard |
| `GET` | `/api/predictions/leaderboard/me` | Bearer JWT | Current user's rank and stats |
| `GET` | `/api/ai/status` | Public | Non-secret AI config status (`{ configured, model }`) |
| `GET` | `/api/ai/insights/:matchId` | Public | Match metrics + optional AI summary |
| `POST` | `/api/ai/ask` | Bearer JWT (15/min) | Grounded match Q&A (`2–300` chars) |
| `GET` | `/api/chat/:matchId` | Public | Recent approved, non-deleted chat messages |
| `POST` | `/api/chat/:matchId` | Bearer JWT (20/min) | Moderated chat submission (`201` / `422`) |

## WebSocket Endpoint & Events
Connect at: `ws(s)://<host>/ws?matchId=demo&since=<lastSeq>`
- `{ "type": "ball", "seq": ..., "matchId": "demo", ... }` — persisted ball event
- `{ "type": "commentary", "seq": ..., "commentary": "...", "commentaryStatus": "GENERATED" }` — async AI commentary update
- `{ "type": "CHAT_MESSAGE", "matchId": "demo", "message": { ... } }` — approved live fan chat message
- `{ "type": "error", "code": "...", "message": "..." }` — validation / frame errors

---

## Testing
- **50-client WebSocket Load Test:**
  ```bash
  node server/tests/websocketLoadTest.js
  ```
- **Frontend Production Build:**
  ```bash
  npm run build --prefix client
  ```

---

## Production Deployment Guide (Single-Origin Always-On Service)

Recommended providers: **Render (Starter always-on Web Service)** or **Railway (always-on service)**.  
> *Important:* Avoid free sleeping tiers if continuous 24/7 cricket simulation and uninterrupted WebSocket connections are required (e.g., through January 31).

### Service Configuration
- **Root Directory:** `.` (project root)
- **Build Command:** `npm run install:all && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Instances:** **1** (ensures only a single simulator generates balls for `demo`)

### Required Production Environment Variables
```env
NODE_ENV=production
PORT=<assigned by hosting provider>
CLIENT_URL=https://<your-deployed-domain>
MONGODB_URI=<your-mongodb-atlas-uri>
JWT_SECRET=<strong-random-32+-char-secret>
JWT_EXPIRES_IN=7d
GEMINI_API_KEY=<your-gemini-api-key>
GEMINI_MODEL=gemini-2.5-flash
GEMINI_TIMEOUT_MS=8000
DEMO_BALL_INTERVAL_MS=3000
```

### MongoDB Atlas Network Access
In MongoDB Atlas → **Network Access**:
- Allow your hosting provider's outbound IP addresses (or `0.0.0.0/0` if using dynamic cloud IPs, protected with a strong dedicated DB user password and least-privilege `readWrite` role on `krikbuzz_live`).

---

## GitHub Submission Checklist
Since this folder is not yet initialized as a Git repository:
```bash
git init
git add .
git status   # Confirm server/.env, node_modules/, client/dist/ are NOT staged
git commit -m "feat: complete Krikbuzz Live (Phases 1-8)"
# Create a NEW public GitHub repo (after Dec 21, 2026) and link it:
git remote add origin https://github.com/<your-username>/<your-new-repo>.git
git branch -M main
git push -u origin main
```

---

## Screenshots
*(Add captured screenshots here before final submission)*
- `docs/screenshots/live-match.png`
- `docs/screenshots/predictions.png`
- `docs/screenshots/leaderboard.png`
- `docs/screenshots/ai-and-chat.png`
