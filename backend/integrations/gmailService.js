const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');
const AuditLog = require('../models/AuditLog');

const TOKEN_PATH = path.join(__dirname, '../.gmail_tokens.json');

function loadTokens() {
  try {
    if (fs.existsSync(TOKEN_PATH)) {
      return JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf8'));
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

let savedTokens = loadTokens();

function getOAuthClient() {
  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  const redirectUri = process.env.GMAIL_REDIRECT_URI || 'http://localhost:5000/api/gmail/callback';

  if (!clientId || !clientSecret) {
    throw new Error('GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET must be set in backend/.env');
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  if (savedTokens) {
    oauth2Client.setCredentials(savedTokens);
  }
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
  savedTokens = tokens;
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));
  return tokens;
}

function isGmailConnected() {
  return Boolean(savedTokens);
}

async function listRecentEmails(maxResults = 5) {
  if (!savedTokens) {
    return { success: false, message: 'Gmail is not connected yet. Visit http://localhost:5000/api/gmail/auth to connect.' };
  }
  const auth = getOAuthClient();
  const gmail = google.gmail({ version: 'v1', auth });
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

async function sendEmail({ to, subject, body }) {
  if (!savedTokens) {
    return { success: false, message: 'Gmail is not connected yet. Visit http://localhost:5000/api/gmail/auth to connect.' };
  }
  const auth = getOAuthClient();
  const gmail = google.gmail({ version: 'v1', auth });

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

module.exports = {
  getAuthUrl,
  handleOAuthCallback,
  isGmailConnected,
  listRecentEmails,
  sendEmail,
};
