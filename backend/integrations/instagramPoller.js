const { generatePublicReply } = require('../services/openaiService');
const { callInstagram, sendInstagramReply, isWebhookAnswering } = require('../services/instagramService');

// Backup for DMs that Meta does not deliver through the webhook: reads the inbox every 10 seconds
const POLL_INTERVAL_MS = 10 * 1000;
const PAUSE_AFTER_ERROR_MS = 60 * 1000; // e.g. when Meta says we ask too often
const RETRY_AFTER_MS = 30 * 1000; // e.g. when the AI is busy
const MIN_AGE_MS = 4 * 1000; // gives the webhook time to start answering
const MAX_AGE_MS = 8 * 60 * 60 * 1000; // covers the 3-10 AM pause; older chats never get a surprise reply
const MAX_TRACKED = 1000;
// Instagram does not say whether it was a reel, photo or voice message, so one note covers all
const MEDIA_NOTE_START =
  'Dhanyavaad! Main ek AI assistant hoon, isliye reel, photo ya voice message dekh ya sun nahi sakti.';
const MEDIA_NOTE = `${MEDIA_NOTE_START} AV sir khud dekhkar aapko reply karenge. 😊`;
const MEDIA_NOTE_GAP_MS = 24 * 60 * 60 * 1000; // at most one note per person per day

const attempted = new Set();
const finishedChats = new Map(); // chat id -> its updated_time when nothing was left to do
const retryTimes = new Map(); // chat id -> earliest next try after a failure
const mediaNoteTimes = new Map(); // sender id -> when the last note was sent
let accountId = null;
let running = false;
let pausedUntil = 0;

function markAttempted(messageId) {
  attempted.add(messageId);
  if (attempted.size > MAX_TRACKED) attempted.delete(attempted.values().next().value);
}

async function getAccountId(token) {
  if (!accountId) {
    const { data } = await callInstagram('me/assigned_instagram_accounts?fields=id', token);
    if (data?.length !== 1) throw new Error(`Expected 1 Instagram account, found ${data?.length || 0}.`);
    accountId = data[0].id;
  }
  return accountId;
}

function getAge(message) {
  return Date.now() - new Date(message.created_time).getTime();
}

function saveMediaNoteTime(senderId, time) {
  mediaNoteTimes.delete(senderId);
  mediaNoteTimes.set(senderId, time);
  if (mediaNoteTimes.size > MAX_TRACKED) mediaNoteTimes.delete(mediaNoteTimes.keys().next().value);
}

async function sendMediaNoteOncePerDay(chatId, senderId, ownId, token) {
  if (Date.now() - (mediaNoteTimes.get(senderId) || 0) < MEDIA_NOTE_GAP_MS) return;
  // Memory is lost when the server restarts, so the chat itself is checked too
  const { data } = await callInstagram(
    `${chatId}/messages?fields=created_time,from,message&limit=100`,
    token
  );
  const lastNote = (data || []).find((item) => item.from?.id === ownId && item.message?.startsWith(MEDIA_NOTE_START));
  if (lastNote && getAge(lastNote) < MEDIA_NOTE_GAP_MS) {
    saveMediaNoteTime(senderId, new Date(lastNote.created_time).getTime());
    return;
  }
  saveMediaNoteTime(senderId, Date.now());
  await sendInstagramReply(ownId, senderId, MEDIA_NOTE, token);
  console.log('[Instagram Poller] Media note sent.');
}

// Returns false when the chat must be looked at again at the next check
async function replyIfNeeded(chatId, ownId, token) {
  const { data } = await callInstagram(
    `${chatId}/messages?fields=id,created_time,from,message&limit=10`,
    token
  );
  const messages = data || []; // newest first
  const latest = messages[0];
  // Our own message being the latest means this chat is already answered
  if (!latest?.from?.id || latest.from.id === ownId) return true;
  const age = getAge(latest);
  if (!(age <= MAX_AGE_MS)) return true;
  if (age < MIN_AGE_MS || isWebhookAnswering(latest.from.id)) return false;

  // A reel sent right after a text must not hide that text
  const lastOwnIndex = messages.findIndex((item) => item.from?.id === ownId);
  const unanswered = lastOwnIndex === -1 ? messages : messages.slice(0, lastOwnIndex);
  const latestText = unanswered.find((item) => item.message?.trim() && getAge(item) <= MAX_AGE_MS);
  if (!latestText) {
    await sendMediaNoteOncePerDay(chatId, latest.from.id, ownId, token);
    return true;
  }
  if (attempted.has(latestText.id)) return true;

  const history = messages
    .filter((item) => item.message?.trim())
    .reverse()
    .map((item) => ({
      role: item.from?.id === ownId ? 'assistant' : 'user',
      content: item.message,
    }));
  const { reply } = await generatePublicReply({ messages: history, channel: 'Instagram' });
  if (!reply) return false;
  // Marked only now: if the AI was busy, the next check tries again; a failed send is not repeated
  markAttempted(latestText.id);
  await sendInstagramReply(ownId, latest.from.id, reply, token);
  console.log('[Instagram Poller] Reply sent.');
  return true;
}

async function pollOnce() {
  const token = process.env.IG_PAGE_ACCESS_TOKEN?.trim();
  if (running || !token || Date.now() < pausedUntil) return;
  running = true;
  try {
    const ownId = await getAccountId(token);
    // Asking for the messages of all chats at once takes about 10 seconds, so only changed ones are read
    const { data } = await callInstagram(
      `${ownId}/conversations?platform=instagram&limit=20&fields=updated_time`,
      token
    );
    for (const { id, updated_time: updatedAt } of data || []) {
      if (finishedChats.get(id) === updatedAt || Date.now() - new Date(updatedAt).getTime() > MAX_AGE_MS) continue;
      if (Date.now() < (retryTimes.get(id) || 0)) continue;
      retryTimes.delete(id);
      try {
        if (await replyIfNeeded(id, ownId, token)) {
          finishedChats.set(id, updatedAt);
          if (finishedChats.size > MAX_TRACKED) finishedChats.delete(finishedChats.keys().next().value);
        }
      } catch (error) {
        retryTimes.set(id, Date.now() + RETRY_AFTER_MS);
        console.error('[Instagram Poller] Reply failed:', error.message);
      }
    }
  } catch (error) {
    pausedUntil = Date.now() + PAUSE_AFTER_ERROR_MS;
    console.error('[Instagram Poller] Inbox check failed, next try in a minute:', error.message);
  } finally {
    running = false;
  }
}

// On by default only on Render, so a local copy never answers the same DM twice
function startInstagramPoller() {
  const setting = process.env.IG_POLLING?.trim() || (process.env.RENDER ? 'on' : 'off');
  if (setting !== 'on') return;
  console.log('[Instagram Poller] Checking the inbox every 10 seconds.');
  pollOnce();
  setInterval(pollOnce, POLL_INTERVAL_MS);
}

module.exports = { startInstagramPoller, pollOnce };
