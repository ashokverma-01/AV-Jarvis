const express = require('express');
const {
  getAuthUrl,
  handleOAuthCallback,
  isGmailConnected,
} = require('../integrations/gmailService');

const router = express.Router();

router.get('/status', async (req, res) => {
  res.json({ connected: await isGmailConnected() });
});

router.get('/auth', (req, res, next) => {
  try {
    const url = getAuthUrl();
    res.redirect(url);
  } catch (error) {
    next(error);
  }
});

router.get('/callback', async (req, res, next) => {
  try {
    const { code } = req.query;
    if (!code) {
      res.status(400);
      throw new Error('Missing OAuth code');
    }
    await handleOAuthCallback(code);
    res.send('<h2>Gmail connected to AV JARVIS AI! You can close this tab.</h2>');
  } catch (error) {
    next(error);
  }
});

module.exports = router;
