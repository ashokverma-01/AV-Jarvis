const API_BASE = '/api';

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
