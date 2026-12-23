const express = require('express');
const {
  isPasswordSet,
  isCorrectPassword,
  startSession,
  endSession,
  isLoggedIn,
} = require('../middleware/authMiddleware');

const router = express.Router();

// Counted for everyone together, because a sender address can be faked
const MAX_FAILURES = 20;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
let failures = 0;
let windowStart = 0;

router.get('/status', (req, res) => {
  res.json({ loggedIn: isLoggedIn(req), passwordSet: isPasswordSet });
});

router.post('/login', (req, res) => {
  if (!isPasswordSet) {
    return res.status(503).json({ message: 'Set TANIYA_PASSWORD (8 or more characters) on the server first.' });
  }
  if (Date.now() - windowStart > FAILURE_WINDOW_MS) {
    windowStart = Date.now();
    failures = 0;
  }
  if (failures >= MAX_FAILURES) {
    return res.status(429).json({ message: 'Too many wrong passwords. Try again in 15 minutes.' });
  }
  if (!isCorrectPassword(req.body?.password ?? '')) {
    failures += 1;
    return res.status(401).json({ message: 'Wrong password.' });
  }
  startSession(res);
  return res.json({ loggedIn: true });
});

router.post('/logout', (req, res) => {
  endSession(res);
  res.json({ loggedIn: false });
});

module.exports = router;
