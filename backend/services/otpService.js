const crypto = require('crypto');

const OWNER_EMAIL = process.env.OWNER_EMAIL?.trim().toLowerCase() || '';
const RESEND_API_KEY = process.env.RESEND_API_KEY?.trim() || '';
// Without both settings the login stays password-only, so nobody gets locked out by a deploy
const isOtpEnabled = Boolean(OWNER_EMAIL && RESEND_API_KEY);
if (!isOtpEnabled) console.warn('[Login] Email codes are off. Set OWNER_EMAIL and RESEND_API_KEY to turn them on.');

const CODE_LIFETIME_MS = 10 * 60 * 1000;
const RESEND_WAIT_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;

let pending = null; // Only the newest code works
let lastSentAt = 0;

const hash = (text) => crypto.createHash('sha256').update(String(text)).digest();
const isSame = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));

const isOwnerEmail = (email) => isSame(String(email).trim().toLowerCase(), OWNER_EMAIL);

function getMaskedEmail() {
  const [name, domain] = OWNER_EMAIL.split('@');
  return `${name.slice(0, 2)}•••@${domain}`;
}

function getSecondsUntilNextCode() {
  return Math.max(0, Math.ceil((lastSentAt + RESEND_WAIT_MS - Date.now()) / 1000));
}

async function emailCode(code) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Taniya <onboarding@resend.dev>',
      to: [OWNER_EMAIL],
      subject: `${code} is your Taniya login code`,
      text: `Your Taniya login code is ${code}. It works for 10 minutes.\n\nIf you did not try to log in, someone knows your password. Change it.`,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(`Resend answered ${response.status} ${detail.name || ''}`.trim());
  }
}

async function sendCode() {
  const previousSentAt = lastSentAt;
  lastSentAt = Date.now();
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  try {
    await emailCode(code);
  } catch (error) {
    lastSentAt = previousSentAt;
    throw error;
  }
  pending = {
    challenge: crypto.randomBytes(24).toString('hex'),
    codeHash: hash(code),
    expires: Date.now() + CODE_LIFETIME_MS,
    attempts: 0,
  };
  return pending.challenge;
}

function isCorrectCode(challenge, code) {
  if (!pending || pending.expires < Date.now() || !isSame(challenge, pending.challenge)) return false;
  pending.attempts += 1;
  const isCorrect = crypto.timingSafeEqual(hash(String(code).trim()), pending.codeHash);
  if (isCorrect || pending.attempts >= MAX_ATTEMPTS) pending = null;
  return isCorrect;
}

module.exports = {
  isOtpEnabled,
  isOwnerEmail,
  getMaskedEmail,
  getSecondsUntilNextCode,
  sendCode,
  isCorrectCode,
  RESEND_WAIT_MS,
};
