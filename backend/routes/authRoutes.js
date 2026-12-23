const express = require('express');
const {
  isPasswordSet,
  isCorrectPassword,
  startSession,
  endSession,
  isLoggedIn,
} = require('../middleware/authMiddleware');
const {
  isOtpEnabled,
  isOwnerEmail,
  getMaskedEmail,
  getSecondsUntilNextCode,
  sendCode,
  isCorrectCode,
  RESEND_WAIT_MS,
} = require('../services/otpService');

const router = express.Router();

// Counted for everyone together, because a sender address can be faked
const MAX_FAILURES = 20;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
let failures = 0;
let windowStart = 0;

function isGuessingBlocked() {
  if (Date.now() - windowStart > FAILURE_WINDOW_MS) {
    windowStart = Date.now();
    failures = 0;
  }
  return failures >= MAX_FAILURES;
}

const TOO_MANY_TRIES = { message: 'Too many wrong tries. Try again in 15 minutes.' };

router.get('/status', (req, res) => {
  res.json({ loggedIn: isLoggedIn(req), passwordSet: isPasswordSet, emailCode: isOtpEnabled });
});

router.post('/login', async (req, res) => {
  if (!isPasswordSet) {
    return res.status(503).json({ message: 'Set TANIYA_PASSWORD (8 or more characters) on the server first.' });
  }
  if (isGuessingBlocked()) return res.status(429).json(TOO_MANY_TRIES);

  const isPasswordCorrect = isCorrectPassword(req.body?.password ?? '');
  if (!isPasswordCorrect || (isOtpEnabled && !isOwnerEmail(req.body?.email ?? ''))) {
    failures += 1;
    return res.status(401).json({ message: isOtpEnabled ? 'Wrong email or password.' : 'Wrong password.' });
  }
  if (!isOtpEnabled) {
    startSession(res);
    return res.json({ loggedIn: true });
  }

  const wait = getSecondsUntilNextCode();
  if (wait) return res.status(429).json({ message: `A code was just sent. Wait ${wait} seconds for a new one.` });
  try {
    const challenge = await sendCode();
    return res.json({ loggedIn: false, challenge, sentTo: getMaskedEmail(), resendAfter: RESEND_WAIT_MS / 1000 });
  } catch (error) {
    console.error('[Login] Could not email the code:', error.message);
    return res.status(502).json({ message: 'Could not send the code to your email. Try again in a minute.' });
  }
});

router.post('/verify', (req, res) => {
  if (!isOtpEnabled || !isPasswordSet) return res.status(404).json({ message: 'Email codes are off.' });
  if (isGuessingBlocked()) return res.status(429).json(TOO_MANY_TRIES);
  if (!isCorrectCode(req.body?.challenge ?? '', req.body?.code ?? '')) {
    failures += 1;
    return res.status(401).json({ message: 'Wrong or old code. Check the newest email.' });
  }
  startSession(res);
  return res.json({ loggedIn: true });
});

router.post('/logout', (req, res) => {
  endSession(res);
  res.json({ loggedIn: false });
});

module.exports = router;
