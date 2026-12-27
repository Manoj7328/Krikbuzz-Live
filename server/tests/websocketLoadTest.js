import WebSocket from 'ws';

const WS_BASE = process.env.WS_TEST_URL || 'ws://127.0.0.1:5000/ws';
const MATCH_ID = process.env.WS_TEST_MATCH_ID || 'demo';
const CLIENT_COUNT = Number(process.env.WS_LOAD_CLIENTS) || 50;
const LIVE_OBSERVE_MS = Number(process.env.WS_LOAD_OBSERVE_MS) || 9500;
const RECONNECT_COUNT = Math.min(10, CLIENT_COUNT);

function connectClient(since = 0) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}?matchId=${encodeURIComponent(MATCH_ID)}&since=${since}`);
    const state = {
      ws,
      received: [],
      seen: new Set(),
      duplicates: 0,
      orderingErrors: 0,
      lastSeq: since,
      latencies: [],
      mode: 'INIT', // INIT | LIVE | RECONNECT
    };

    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error(`Client connect timeout (since=${since})`));
    }, 10000);

    ws.on('open', () => {
      clearTimeout(timer);
      resolve(state);
    });

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type !== 'ball') return;

      if (state.seen.has(msg.seq)) {
        state.duplicates += 1;
        return;
      }
      if (state.received.length > 0 && msg.seq <= state.received[state.received.length - 1].seq) {
        state.orderingErrors += 1;
      }

      state.seen.add(msg.seq);
      state.received.push(msg);
      if (msg.seq > state.lastSeq) state.lastSeq = msg.seq;

      if (state.mode === 'LIVE' && msg.seq > state.liveThresholdSeq) {
        const sentAt = new Date(msg.timestamp).getTime();
        const latency = Math.max(0, Date.now() - sentAt);
        state.latencies.push(latency);
      }
    });

    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  console.log(`Starting ${CLIENT_COUNT}-client WebSocket load test on ${WS_BASE} (matchId=${MATCH_ID})...`);

  // 1. Connect 50 clients simultaneously
  const clients = await Promise.all(Array.from({ length: CLIENT_COUNT }, () => connectClient(0)));

  // 2. Allow initial replay to complete
  await wait(3500);
  const replayEndSeq = Math.max(...clients.map((c) => c.lastSeq));
  console.log(`Initial replay complete. Highest seq across clients: ${replayEndSeq}`);

  // 3. Switch to LIVE latency measurement mode & observe new balls
  for (const c of clients) {
    c.liveThresholdSeq = replayEndSeq;
    c.mode = 'LIVE';
  }
  await wait(LIVE_OBSERVE_MS);

  // Collect live balls observed across all clients after replayEndSeq
  const allLiveSeqs = new Set();
  let totalLiveMessages = 0;
  let totalDuplicates = 0;
  let totalOrderingErrors = 0;
  const allLatencies = [];

  for (const c of clients) {
    const liveBalls = c.received.filter((b) => b.seq > replayEndSeq);
    totalLiveMessages += liveBalls.length;
    totalDuplicates += c.duplicates;
    totalOrderingErrors += c.orderingErrors;
    allLatencies.push(...c.latencies);
    for (const b of liveBalls) allLiveSeqs.add(b.seq);
  }

  const expectedLiveSeqs = [...allLiveSeqs].sort((a, b) => a - b);
  let missingSequences = 0;
  for (const c of clients) {
    for (const seq of expectedLiveSeqs) {
      if (!c.seen.has(seq)) missingSequences += 1;
    }
  }

  const avgLatency =
    allLatencies.length > 0
      ? Number((allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length).toFixed(2))
      : 0;
  const maxLatency = allLatencies.length > 0 ? Math.max(...allLatencies) : 0;

  // 4. Disconnect selected clients, wait for new balls, reconnect with lastSeq
  const selected = clients.slice(0, RECONNECT_COUNT);
  const disconnectPoints = selected.map((c) => c.lastSeq);
  for (const c of selected) {
    c.ws.close();
  }

  // Wait for at least 2 new balls to be bowled while disconnected
  await wait(7000);

  const reconnected = await Promise.all(disconnectPoints.map((since) => connectClient(since)));
  await wait(2500);

  let reconnectOk = true;
  let reconnectDetails = '';
  for (let i = 0; i < reconnected.length; i += 1) {
    const rc = reconnected[i];
    const startSince = disconnectPoints[i];
    const missedSeqs = rc.received.map((b) => b.seq);
    if (missedSeqs.length < 2) {
      reconnectOk = false;
      reconnectDetails = `Client ${i} expected >=2 replayed balls, got ${missedSeqs.length}`;
    }
    for (let j = 0; j < missedSeqs.length; j += 1) {
      if (missedSeqs[j] !== startSince + 1 + j) {
        reconnectOk = false;
        reconnectDetails = `Client ${i} sequence gap/order error: since=${startSince}, got=${missedSeqs.join(',')}`;
      }
    }
    if (rc.duplicates > 0) {
      reconnectOk = false;
      reconnectDetails = `Client ${i} received ${rc.duplicates} duplicates on replay`;
    }
  }

  // Cleanup all sockets
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN) c.ws.close();
  }
  for (const rc of reconnected) {
    if (rc.ws.readyState === WebSocket.OPEN) rc.ws.close();
  }

  console.log('\n===== WEBSOCKET 50-CLIENT LOAD TEST REPORT =====');
  console.log(`Total clients:          ${CLIENT_COUNT}`);
  console.log(`Total live balls:       ${expectedLiveSeqs.length} (seqs: ${expectedLiveSeqs.join(', ')})`);
  console.log(`Messages received:      ${totalLiveMessages}`);
  console.log(`Missing sequences:      ${missingSequences}`);
  console.log(`Duplicate sequences:    ${totalDuplicates}`);
  console.log(`Ordering errors:        ${totalOrderingErrors}`);
  console.log(`Average latency (ms):   ${avgLatency}`);
  console.log(`Maximum latency (ms):   ${maxLatency}`);
  console.log(`Latency < 1000ms:       ${maxLatency < 1000 ? 'PASS' : 'FAIL'}`);
  console.log(`Reconnection test:      ${reconnectOk ? 'PASS' : `FAIL (${reconnectDetails})`}`);
  console.log('================================================');

  if (
    expectedLiveSeqs.length === 0 ||
    missingSequences > 0 ||
    totalDuplicates > 0 ||
    totalOrderingErrors > 0 ||
    maxLatency >= 1000 ||
    !reconnectOk
  ) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
