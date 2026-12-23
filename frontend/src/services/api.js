const API_BASE = '/api';
export const LOGGED_OUT_EVENT = 'taniya-logged-out';

export async function getLoginStatus() {
  const response = await fetch(`${API_BASE}/auth/status`);
  if (!response.ok) throw new Error('Could not check the login');
  return response.json();
}

export async function login(password) {
  const response = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || 'Login failed');
  }
}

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
  const data = await response.json();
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
