const crypto = require('crypto');
const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');
const AuditLog = require('../models/AuditLog');
const GmailLogin = require('../models/GmailLogin');

// Where the PC kept the login before it moved to the database
const OLD_TOKEN_PATH = path.join(__dirname, '../.gmail_tokens.json');
const NOT_CONNECTED = 'Gmail is not connected. AV sir must connect it once on his PC: open Taniya there, then Email > Connect Gmail Account.';

// Built from the client secret, which the PC and the website both need anyway
const getKey = () => crypto.scryptSync(process.env.GMAIL_CLIENT_SECRET, 'taniya-gmail-login', 32);

function encrypt(tokens) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64')).join('.');
}

function decrypt(text) {
  const [iv, tag, data] = text.split('.').map((part) => Buffer.from(part, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8'));
}

async function saveTokens(tokens) {
  await GmailLogin.findByIdAndUpdate('owner', { encryptedTokens: encrypt(tokens) }, { upsert: true });
}

async function moveOldLogin() {
  if (!fs.existsSync(OLD_TOKEN_PATH)) return null;
  const tokens = JSON.parse(fs.readFileSync(OLD_TOKEN_PATH, 'utf8'));
  await saveTokens(tokens);
  fs.unlinkSync(OLD_TOKEN_PATH);
  return tokens;
}

// Read every time, so the website notices when Gmail is connected on the PC
async function loadTokens() {
  if (!process.env.GMAIL_CLIENT_ID || !process.env.GMAIL_CLIENT_SECRET) return null;
  try {
    const saved = await GmailLogin.findById('owner').lean();
    return saved ? decrypt(saved.encryptedTokens) : await moveOldLogin();
  } catch (error) {
    console.error('[Gmail] Could not read the saved login:', error.message);
    return null;
  }
}

function getOAuthClient(tokens) {
  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  const redirectUri = process.env.GMAIL_REDIRECT_URI || 'http://localhost:5000/api/gmail/callback';

  if (!clientId || !clientSecret) {
    throw new Error('GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET must be set in backend/.env');
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  if (tokens) oauth2Client.setCredentials(tokens);
  return oauth2Client;
}

function getAuthUrl() {
  const oauth2Client = getOAuthClient();
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
    ],
    prompt: 'consent',
  });
}

async function handleOAuthCallback(code) {
  const oauth2Client = getOAuthClient();
  const { tokens } = await oauth2Client.getToken(code);
  await saveTokens(tokens);
}

async function isGmailConnected() {
  return Boolean(await loadTokens());
}

// Runs a Gmail action with the saved login. Google can end a login, then it must be connected again
async function withGmail(action) {
  const tokens = await loadTokens();
  if (!tokens) return { success: false, message: NOT_CONNECTED };
  try {
    return await action(google.gmail({ version: 'v1', auth: getOAuthClient(tokens) }));
  } catch (error) {
    if (!/invalid_grant/.test(error.message)) throw error;
    await GmailLogin.deleteOne({ _id: 'owner' });
    return { success: false, message: `Google ended the Gmail login. ${NOT_CONNECTED}` };
  }
}

async function readEmails(gmail, maxResults) {
  const listRes = await gmail.users.messages.list({ userId: 'me', maxResults });
  const messages = listRes.data.messages || [];

  const summaries = await Promise.all(
    messages.map(async (m) => {
      const msg = await gmail.users.messages.get({ userId: 'me', id: m.id, format: 'metadata', metadataHeaders: ['From', 'Subject', 'Date'] });
      const headers = msg.data.payload?.headers || [];
      const getHeader = (name) => headers.find((h) => h.name === name)?.value || '';
      return {
        id: m.id,
        from: getHeader('From'),
        subject: getHeader('Subject'),
        date: getHeader('Date'),
        snippet: msg.data.snippet,
      };
    })
  );

  await AuditLog.create({ action: 'gmail_read', target: `count:${summaries.length}`, status: 'success' });
  return { success: true, emails: summaries };
}

async function sendOneEmail(gmail, { to, subject, body }) {
  const rawMessage = [
    `To: ${to}`,
    `Subject: ${subject}`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    body,
  ].join('\n');

  const encodedMessage = Buffer.from(rawMessage)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw: encodedMessage },
  });

  await AuditLog.create({ action: 'gmail_send', target: to, status: 'success', details: subject });
  return { success: true, message: `Email sent to ${to} with subject "${subject}".` };
}

const listRecentEmails = (maxResults = 5) => withGmail((gmail) => readEmails(gmail, maxResults));
const sendEmail = (email) => withGmail((gmail) => sendOneEmail(gmail, email));

// The connected account's own Gmail address (used to email the owner his morning brief).
const getMyAddress = () =>
  withGmail(async (gmail) => {
    const res = await gmail.users.getProfile({ userId: 'me' });
    return { success: true, email: res.data.emailAddress };
  });

module.exports = {
  getAuthUrl,
  handleOAuthCallback,
  isGmailConnected,
  listRecentEmails,
  sendEmail,
  getMyAddress,
};
