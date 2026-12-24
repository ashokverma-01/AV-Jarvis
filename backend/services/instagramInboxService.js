// Shows the owner the new Instagram DMs in the chat. The list is written by code, not by the AI:
// DM text is untrusted and must not reach an AI that can control the PC or send emails.
const AuditLog = require('../models/AuditLog');
const { callInstagram, getAccountId } = require('./instagramService');

const NEW_MESSAGE_MS = 24 * 60 * 60 * 1000;
const MAX_CHATS = 5;
const MAX_TEXT_LENGTH = 150;
const LIST_START = 'Instagram ke naye message:';

const simplify = (name) => String(name || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

async function getChats(ownId, token) {
  const { data } = await callInstagram(
    `${ownId}/conversations?platform=instagram&limit=50&fields=updated_time,participants`,
    token
  );
  return (data || [])
    .map((chat) => ({
      id: chat.id,
      updatedAt: new Date(chat.updated_time).getTime(),
      person: chat.participants?.data?.find((participant) => participant.id !== ownId),
    }))
    .filter((chat) => chat.person?.username);
}

function describeChat(username, messages, ownId) {
  const firstReceived = messages.findIndex((item) => item.from?.id !== ownId);
  if (firstReceived === -1) return null;
  const received = messages.slice(firstReceived);
  const nextOwn = received.findIndex((item) => item.from?.id === ownId);
  const newest = (nextOwn === -1 ? received : received.slice(0, nextOwn)).slice(0, 3);
  if (Date.now() - new Date(newest[0].created_time).getTime() > NEW_MESSAGE_MS) return null;

  const texts = newest
    .reverse()
    .map((item) => {
      const text = (item.message || '').replace(/\s+/g, ' ').trim();
      if (!text) return 'photo, reel ya voice message';
      return `"${text.length > MAX_TEXT_LENGTH ? `${text.slice(0, MAX_TEXT_LENGTH)}...` : text}"`;
    })
    .join(', ');
  const time = new Date(newest.at(-1).created_time).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${username} (${time}): ${texts}. ${firstReceived > 0 ? 'Jawab ja chuka hai.' : 'Jawab baaki hai.'}`;
}

async function readInstagramMessages(username) {
  const token = process.env.IG_PAGE_ACCESS_TOKEN?.trim();
  if (!token) return 'Instagram abhi is server par juda nahi hai, AV sir.';
  const ownId = await getAccountId(token);
  const chats = await getChats(ownId, token);
  const query = simplify(username);
  const wanted = chats
    .filter((chat) => simplify(chat.person.username).includes(query))
    .filter((chat) => Date.now() - chat.updatedAt < NEW_MESSAGE_MS)
    .slice(0, MAX_CHATS);
  const lines = await Promise.all(
    wanted.map(async (chat) => {
      const { data } = await callInstagram(
        `${chat.id}/messages?fields=created_time,from,message&limit=10`,
        token
      );
      return describeChat(chat.person.username, data || [], ownId);
    })
  );
  const found = lines.filter(Boolean);
  await AuditLog.create({ action: 'instagram_read', target: `count:${found.length}`, status: 'success' });
  if (!found.length) {
    return `Pichhle 24 ghante mein Instagram par ${query ? `"${username}" ka ` : ''}koi naya message nahi mila, AV sir.`;
  }
  return [LIST_START, ...found.map((line, index) => `${index + 1}. ${line}`)].join('\n');
}

// What the AI may see of an earlier list: the names, not what strangers wrote
function hideMessageTexts(content) {
  if (!content.startsWith(LIST_START)) return content;
  const names = [...content.matchAll(/^\d+\. ([\w.]+) \(/gm)].map((match) => match[1]);
  return `(Instagram list shown to AV sir. New messages from: ${names.join(', ')}. You cannot see the texts.)`;
}

module.exports = { readInstagramMessages, hideMessageTexts };
