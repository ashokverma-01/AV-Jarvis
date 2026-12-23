const { generatePublicReply } = require('../services/openaiService');
const { callInstagram, sendInstagramReply } = require('../services/instagramService');

// Backup for DMs that Meta does not deliver through the webhook: reads the inbox every minute
const POLL_INTERVAL_MS = 60 * 1000;
const MIN_AGE_MS = 15 * 1000; // gives the webhook time to answer first
const MAX_AGE_MS = 5 * 60 * 60 * 1000; // covers the 2-6 AM pause; older chats never get a surprise reply
const MAX_TRACKED = 1000;
// Instagram does not say whether it was a reel, photo or voice message, so one note covers all
const MEDIA_NOTE =
  'Dhanyavaad! Main ek AI assistant hoon, isliye reel, photo ya voice message dekh ya sun nahi sakti. ' +
  'Owner khud dekhkar aapko reply karenge. 😊';
const MEDIA_NOTE_GAP_MS = 24 * 60 * 60 * 1000; // at most one note per person per day

const attempted = new Set();
const mediaNoteTimes = new Map(); // sender id -> when the last note was sent
let accountId = null;
let running = false;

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

async function sendMediaNoteOncePerDay(conversation, senderId, ownId, token) {
  if (Date.now() - (mediaNoteTimes.get(senderId) || 0) < MEDIA_NOTE_GAP_MS) return;
  // Memory is lost when the server restarts, so the chat itself is checked too
  const { data } = await callInstagram(
    `${conversation.id}/messages?fields=created_time,from,message&limit=100`,
    token
  );
  const lastNote = (data || []).find((item) => item.from?.id === ownId && item.message === MEDIA_NOTE);
  if (lastNote && getAge(lastNote) < MEDIA_NOTE_GAP_MS) {
    saveMediaNoteTime(senderId, new Date(lastNote.created_time).getTime());
    return;
  }
  saveMediaNoteTime(senderId, Date.now());
  await sendInstagramReply(ownId, senderId, MEDIA_NOTE, token);
  console.log('[Instagram Poller] Media note sent.');
}

async function replyIfNeeded(conversation, ownId, token) {
  const messages = conversation.messages?.data || []; // newest first
  const latest = messages[0];
  // Our own message being the latest means this chat is already answered
  if (!latest?.from?.id || latest.from.id === ownId) return;
  const age = getAge(latest);
  if (!(age >= MIN_AGE_MS && age <= MAX_AGE_MS)) return;

  // A reel sent right after a text must not hide that text
  const lastOwnIndex = messages.findIndex((item) => item.from?.id === ownId);
  const unanswered = lastOwnIndex === -1 ? messages : messages.slice(0, lastOwnIndex);
  const latestText = unanswered.find((item) => item.message?.trim() && getAge(item) <= MAX_AGE_MS);
  if (!latestText) {
    await sendMediaNoteOncePerDay(conversation, latest.from.id, ownId, token);
    return;
  }
  if (attempted.has(latestText.id)) return;

  const history = messages
    .filter((item) => item.message?.trim())
    .reverse()
    .map((item) => ({
      role: item.from?.id === ownId ? 'assistant' : 'user',
      content: item.message,
    }));
  const { reply } = await generatePublicReply({ messages: history, channel: 'Instagram' });
  if (!reply) return;
  // Marked only now: if the AI was busy, the next check tries again; a failed send is not repeated
  markAttempted(latestText.id);
  await sendInstagramReply(ownId, latest.from.id, reply, token);
  console.log('[Instagram Poller] Reply sent.');
}

async function pollOnce() {
  const token = process.env.IG_PAGE_ACCESS_TOKEN?.trim();
  if (running || !token) return;
  running = true;
  try {
    const ownId = await getAccountId(token);
    const { data } = await callInstagram(
      `${ownId}/conversations?platform=instagram&limit=20` +
        '&fields=messages.limit(10){id,created_time,from,message}',
      token
    );
    for (const conversation of data || []) {
      try {
        await replyIfNeeded(conversation, ownId, token);
      } catch (error) {
        console.error('[Instagram Poller] Reply failed:', error.message);
      }
    }
  } catch (error) {
    console.error('[Instagram Poller] Inbox check failed:', error.message);
  } finally {
    running = false;
  }
}

// On by default only on Render, so a local copy never answers the same DM twice
function startInstagramPoller() {
  const setting = process.env.IG_POLLING?.trim() || (process.env.RENDER ? 'on' : 'off');
  if (setting !== 'on') return;
  console.log('[Instagram Poller] Checking the inbox every minute.');
  pollOnce();
  setInterval(pollOnce, POLL_INTERVAL_MS);
}

module.exports = { startInstagramPoller, pollOnce };
