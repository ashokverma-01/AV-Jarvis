const express = require('express');
const crypto = require('crypto');
const { generatePublicReply } = require('../services/openaiService');

const router = express.Router();

const MAX_REPLY_BYTES = 1000; // Instagram's limit for one text message
const HISTORY_LIMIT = 10;
const HISTORY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_TRACKED = 1000;

// Kept in memory only, so DMs are not exposed through /api/chat/history
const histories = new Map();
const seenMessageIds = new Set();

function hasValidSignature(req) {
  const secret = process.env.META_APP_SECRET?.trim();
  if (!secret) {
    console.warn('[Instagram Webhook] META_APP_SECRET is not set, so signatures are not checked.');
    return true;
  }
  const received = Buffer.from(String(req.get('x-hub-signature-256') || ''));
  const expected = Buffer.from(
    `sha256=${crypto.createHmac('sha256', secret).update(req.rawBody || '').digest('hex')}`
  );
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

// Meta resends a webhook when our answer is slow; reply only once per message
function isDuplicate(messageId) {
  if (!messageId) return false;
  if (seenMessageIds.has(messageId)) return true;
  seenMessageIds.add(messageId);
  if (seenMessageIds.size > MAX_TRACKED) {
    seenMessageIds.delete(seenMessageIds.values().next().value);
  }
  return false;
}

function getHistory(senderId) {
  const saved = histories.get(senderId);
  return saved && Date.now() - saved.updatedAt < HISTORY_TTL_MS ? saved.messages : [];
}

function saveHistory(senderId, messages) {
  histories.delete(senderId);
  histories.set(senderId, { messages: messages.slice(-HISTORY_LIMIT), updatedAt: Date.now() });
  if (histories.size > MAX_TRACKED) {
    histories.delete(histories.keys().next().value);
  }
}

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

async function sendInstagramMessage(accountId, recipientId, text, pageToken) {
  const version = process.env.IG_GRAPH_VERSION?.trim() || 'v27.0';
  const response = await fetch(`https://graph.facebook.com/${version}/${accountId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pageToken}` },
    body: JSON.stringify({ recipient: { id: recipientId }, message: { text } }),
  });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    const hint = error?.code === 190 ? ' Update IG_PAGE_ACCESS_TOKEN.' : '';
    throw new Error(
      `Meta rejected the reply (HTTP ${response.status}, code ${error?.code}): ${error?.message}.${hint}`
    );
  }
}

async function handleEvent(event, accountId, pageToken) {
  const senderId = event.sender?.id;
  const text = event.message?.text?.trim();
  if (!senderId || !text || event.message.is_echo || senderId === accountId) return;
  if (isDuplicate(event.message.mid)) return;

  const messages = [...getHistory(senderId), { role: 'user', content: text }];
  const { reply } = await generatePublicReply({ messages, channel: 'Instagram' });
  if (!reply) return;

  const finalReply = trimToBytes(reply, MAX_REPLY_BYTES);
  await sendInstagramMessage(accountId, senderId, finalReply, pageToken);
  console.log('[Instagram Webhook] Reply sent.');
  saveHistory(senderId, [...messages, { role: 'assistant', content: finalReply }]);
}

// Depending on the login setup, Meta sends DMs as entry.messaging or as entry.changes
function getMessageEvents(entry) {
  const fromChanges = (entry.changes || [])
    .filter((change) => change.field === 'messages' && change.value)
    .map((change) => change.value);
  return [...(entry.messaging || []), ...fromChanges];
}

// Meta Webhook Verification
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const verifyToken = process.env.IG_VERIFY_TOKEN || 'av_jarvis_ig_verify';
  if (mode === 'subscribe' && token === verifyToken) {
    return res.status(200).type('text/plain').send(String(challenge));
  }
  return res.sendStatus(403);
});

// Incoming Instagram DM Handler
router.post('/webhook', async (req, res) => {
  if (!hasValidSignature(req)) {
    console.warn('[Instagram Webhook] Rejected: invalid signature.');
    return res.sendStatus(403);
  }
  res.sendStatus(200);

  const pageToken = process.env.IG_PAGE_ACCESS_TOKEN?.trim();
  if (!pageToken) {
    console.error('[Instagram Webhook] IG_PAGE_ACCESS_TOKEN is not set, cannot reply.');
    return;
  }

  for (const entry of req.body?.entry || []) {
    const events = getMessageEvents(entry);
    // Counts only: message text and sender IDs stay out of the logs
    console.log(`[Instagram Webhook] Received ${events.length} message event(s).`);
    for (const event of events) {
      try {
        await handleEvent(event, entry.id, pageToken);
      } catch (error) {
        console.error('[Instagram Webhook] Error:', error.message);
      }
    }
  }
});

module.exports = router;
