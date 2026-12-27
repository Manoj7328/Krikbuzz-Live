import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'krikbuzz_token';

const baseURL = import.meta.env.VITE_API_URL || '/api';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export const api = axios.create({
  baseURL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically attach JWT Bearer token to every request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Clear invalid sessions on 401 responses (skip explicit login/signup forms)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthCredentialRequest =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/signup');

    if (status === 401 && !isAuthCredentialRequest) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
    }

    return Promise.reject(error);
  }
);

export async function checkHealth() {
  const { data } = await api.get('/health');
  return data;
}

export async function signupApi({ name, email, password }) {
  const { data } = await api.post('/auth/signup', { name, email, password });
  return data;
}

export async function loginApi({ email, password }) {
  const { data } = await api.post('/auth/login', { email, password });
  return data;
}

export async function getMeApi() {
  const { data } = await api.get('/auth/me');
  return data;
}

export async function getFanStatusApi() {
  const { data } = await api.get('/fan/status');
  return data;
}

export async function getAdminStatusApi() {
  const { data } = await api.get('/admin/status');
  return data;
}

export async function getMatchesApi() {
  const { data } = await api.get('/matches');
  return data;
}

export async function getMatchApi(matchId = 'demo') {
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}`);
  return data;
}

export async function getMatchBallsApi(matchId = 'demo', since = 0) {
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}/balls`, {
    params: { since },
  });
  return data;
}

export async function submitPredictionApi({ matchId = 'demo', cycleId, predictionType, predictionValue }) {
  const { data } = await api.post('/predictions', {
    matchId,
    cycleId,
    predictionType,
    predictionValue,
  });
  return data;
}

export async function getMyPredictionsApi() {
  const { data } = await api.get('/predictions/my');
  return data;
}

export async function getMatchPredictionsApi(matchId = 'demo') {
  const { data } = await api.get(`/predictions/match/${encodeURIComponent(matchId)}`);
  return data;
}

export async function getLeaderboardApi(limit = 50) {
  const { data } = await api.get('/predictions/leaderboard', { params: { limit } });
  return data;
}

export async function getMyLeaderboardRankApi() {
  const { data } = await api.get('/predictions/leaderboard/me');
  return data;
}

export async function askAiApi({ matchId = 'demo', question }) {
  const { data } = await api.post('/ai/ask', { matchId, question });
  return data;
}

export async function getMatchInsightsApi(matchId = 'demo') {
  const { data } = await api.get(`/ai/insights/${encodeURIComponent(matchId)}`);
  return data;
}

export async function getChatHistoryApi(matchId = 'demo', limit = 50) {
  const { data } = await api.get(`/chat/${encodeURIComponent(matchId)}`, {
    params: { limit },
  });
  return data;
}

export async function postChatMessageApi(matchId = 'demo', message) {
  const { data } = await api.post(`/chat/${encodeURIComponent(matchId)}`, { message });
  return data;
}
