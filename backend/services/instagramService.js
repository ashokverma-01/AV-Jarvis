const MAX_REPLY_BYTES = 1000; // Instagram's limit for one text message

function trimToBytes(text, maxBytes) {
  let result = '';
  let size = 0;
  for (const char of text) {
    size += Buffer.byteLength(char);
    if (size > maxBytes) break;
    result += char;
  }
  return result;
}

async function callInstagram(path, token, body) {
  const version = process.env.IG_GRAPH_VERSION?.trim() || 'v27.0';
  const response = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const hint = data.error?.code === 190 ? ' Update IG_PAGE_ACCESS_TOKEN.' : '';
    throw new Error(
      `Meta rejected the request (HTTP ${response.status}, code ${data.error?.code}): ${data.error?.message}.${hint}`
    );
  }
  return data;
}

let accountId = null;

async function getAccountId(token) {
  if (!accountId) {
    const { data } = await callInstagram('me/assigned_instagram_accounts?fields=id', token);
    if (data?.length !== 1) throw new Error(`Expected 1 Instagram account, found ${data?.length || 0}.`);
    accountId = data[0].id;
  }
  return accountId;
}

// Returns the text that was actually sent
async function sendInstagramReply(accountId, recipientId, text, token) {
  const finalText = trimToBytes(text, MAX_REPLY_BYTES);
  await callInstagram(`${accountId}/messages`, token, {
    recipient: { id: recipientId },
    message: { text: finalText },
  });
  return finalText;
}

// Lets the inbox check leave a chat alone while the webhook is answering it
const WEBHOOK_GRACE_MS = 60 * 1000;
const webhookTimes = new Map();

function noteWebhookMessage(senderId) {
  webhookTimes.delete(senderId);
  webhookTimes.set(senderId, Date.now());
  if (webhookTimes.size > 1000) webhookTimes.delete(webhookTimes.keys().next().value);
}

function isWebhookAnswering(senderId) {
  return Date.now() - (webhookTimes.get(senderId) || 0) < WEBHOOK_GRACE_MS;
}

module.exports = {
  callInstagram,
  getAccountId,
  sendInstagramReply,
  noteWebhookMessage,
  isWebhookAnswering,
};
