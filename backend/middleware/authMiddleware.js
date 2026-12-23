const crypto = require('crypto');

const COOKIE_NAME = 'taniya_session';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 8;

const PASSWORD = process.env.TANIYA_PASSWORD?.trim() || '';
const isPasswordSet = PASSWORD.length >= MIN_PASSWORD_LENGTH;
// Built from the password, so changing the password logs out every device
const SESSION_KEY = isPasswordSet
  ? crypto.scryptSync(PASSWORD, `taniya-session:${process.env.JWT_SECRET || ''}`, 32)
  : null;

const hash = (text) => crypto.createHash('sha256').update(String(text)).digest();
const sign = (text) => crypto.createHmac('sha256', SESSION_KEY).update(text).digest('hex');

function isCorrectPassword(password) {
  return isPasswordSet && crypto.timingSafeEqual(hash(password), hash(PASSWORD));
}

function getCookieOptions() {
  // Lax keeps other websites from using the session but lets the Gmail login come back
  return { httpOnly: true, sameSite: 'lax', secure: Boolean(process.env.RENDER), path: '/' };
}

function startSession(res) {
  const expires = String(Date.now() + SESSION_MS);
  res.cookie(COOKIE_NAME, `${expires}.${sign(expires)}`, { ...getCookieOptions(), maxAge: SESSION_MS });
}

function endSession(res) {
  res.clearCookie(COOKIE_NAME, getCookieOptions());
}

function isLoggedIn(req) {
  if (!isPasswordSet) return false;
  const cookie = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  const [expires, signature] = (cookie || '').slice(COOKIE_NAME.length + 1).split('.');
  if (!expires || !signature || !(Number(expires) > Date.now())) return false;
  return crypto.timingSafeEqual(hash(signature), hash(sign(expires)));
}

function requireLogin(req, res, next) {
  if (isLoggedIn(req)) return next();
  return res.status(401).json({ message: 'Please log in.' });
}

module.exports = { isPasswordSet, isCorrectPassword, startSession, endSession, isLoggedIn, requireLogin };
