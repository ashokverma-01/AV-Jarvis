const API_BASE = '/api';
export const LOGGED_OUT_EVENT = 'taniya-logged-out';

export async function getLoginStatus() {
  const response = await fetch(`${API_BASE}/auth/status`);
  if (!response.ok) throw new Error('Could not check the login');
  return response.json();
}

async function postAuth(path, body) {
  const response = await fetch(`${API_BASE}/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Login failed');
  return data;
}

export const login = (email, password) => postAuth('login', { email, password });

export const verifyCode = (challenge, code) => postAuth('verify', { challenge, code });

export async function logout() {
  const response = await fetch(`${API_BASE}/auth/logout`, { method: 'POST' });
  if (response.ok) window.dispatchEvent(new Event(LOGGED_OUT_EVENT));
}

export async function checkBackendHealth() {
  const response = await fetch(`${API_BASE}/health`);
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return response.json();
}

export async function sendChatMessage({
  message,
  sessionId = 'default',
  model = 'gpt-4o-mini',
  imageBase64 = null,
  personality = 'friendly',
}) {
  const response = await fetch(`${API_BASE}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sessionId, model, imageBase64, personality }),
  });

  if (response.status === 401) window.dispatchEvent(new Event(LOGGED_OUT_EVENT));
  // The reply is empty when the backend is restarting. Not sent again by itself: an email could go out twice
  const data = await response.json().catch(() => null);
  if (!data) throw new Error('Taniya abhi restart ho rahi thi. 5 second baad dobara boliye.');
  if (!response.ok) {
    throw new Error(data.message || 'Failed to get AI response');
  }
  return data;
}

export async function getChatHistory(sessionId = 'default') {
  const response = await fetch(`${API_BASE}/chat/history?sessionId=${encodeURIComponent(sessionId)}`);
  if (!response.ok) {
    throw new Error('Failed to load chat history');
  }
  return response.json();
}

export async function getActivity() {
  const response = await fetch(`${API_BASE}/logs/activity`);
  if (!response.ok) {
    throw new Error('Failed to load activity');
  }
  return response.json();
}
