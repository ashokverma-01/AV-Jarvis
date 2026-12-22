const express = require('express');
const { generateChatReply } = require('../services/openaiService');

const router = express.Router();

// Meta Webhook Verification
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const verifyToken = process.env.IG_VERIFY_TOKEN || 'av_jarvis_ig_verify';
  if (mode === 'subscribe' && token === verifyToken) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

// Incoming Instagram DM Handler
router.post('/webhook', async (req, res) => {
  res.sendStatus(200);

  try {
    const pageToken = process.env.IG_PAGE_ACCESS_TOKEN?.trim();
    if (!pageToken) return;

    const entries = req.body?.entry || [];
    for (const entry of entries) {
      const messaging = entry.messaging || [];
      for (const event of messaging) {
        const senderId = event.sender?.id;
        const text = event.message?.text;
        if (!senderId || !text || event.message?.is_echo) continue;

        const { reply } = await generateChatReply({
          messages: [{ role: 'user', content: text }],
          personality: 'friendly',
        });

        if (reply) {
          await fetch(
            `https://graph.facebook.com/v21.0/me/messages?access_token=${encodeURIComponent(pageToken)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                recipient: { id: senderId },
                message: { text: reply },
              }),
            }
          );
        }
      }
    }
  } catch (error) {
    console.error('[Instagram Webhook] Error:', error.message);
  }
});

module.exports = router;
