require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { connectDB } = require('./config/db');
const { initWhatsappBot } = require('./integrations/whatsappBot');
const { startInstagramPoller } = require('./integrations/instagramPoller');
const { startKeepAwake } = require('./integrations/keepAwake');
const { startMorningBrief } = require('./integrations/morningBrief');
const healthRoutes = require('./routes/healthRoutes');
const chatRoutes = require('./routes/chatRoutes');
const gmailRoutes = require('./routes/gmailRoutes');
const ttsRoutes = require('./routes/ttsRoutes');
const memoryRoutes = require('./routes/memoryRoutes');
const logsRoutes = require('./routes/logsRoutes');
const reminderRoutes = require('./routes/reminderRoutes');
const authRoutes = require('./routes/authRoutes');
const instagramRoutes = require('./routes/instagramRoutes');
const { requireLogin } = require('./middleware/authMiddleware');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();
const PORT = process.env.PORT || 5000;

connectDB();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(
  express.json({
    limit: '5mb',
    verify: (req, res, buf) => {
      // Meta signs the exact bytes, so keep them for the webhook signature check
      if (req.originalUrl.startsWith('/api/instagram/webhook')) req.rawBody = buf;
    },
  })
);

app.get('/privacy', (req, res) => {
  res.type('html').send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Privacy Policy - AV Jarvis AI</title></head>
<body style="font-family:sans-serif;max-width:720px;margin:40px auto;padding:0 16px;line-height:1.6;">
  <h1>Privacy Policy for AV Jarvis AI</h1>
  <p>Last updated: December 2026</p>
  <p>AV Jarvis AI ("we", "our") uses Meta Platform APIs (Instagram Messaging API) to receive incoming Instagram Direct Messages via webhook and generate automated AI replies on behalf of connected accounts.</p>
  <h2>Data We Process</h2>
  <p>We process incoming message text and sender identifiers solely to generate and return replies in real time. Messages and conversation metadata may be processed using cloud infrastructure (Render, MongoDB Atlas, and Google Gemini API).</p>
  <h2>Data Deletion &amp; Contact</h2>
  <p>To request deletion of your data or for any privacy questions, contact us at <a href="mailto:ak228308@gmail.com">ak228308@gmail.com</a>.</p>
</body>
</html>`);
});

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/instagram', instagramRoutes); // Meta's webhook checks its own signature

// Everything below is for the owner only
app.use('/api', requireLogin);
app.use('/api/chat', chatRoutes);
app.use('/api/gmail', gmailRoutes);
app.use('/api/tts', ttsRoutes);
app.use('/api/memories', memoryRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/reminders', reminderRoutes);

const distPath = path.join(__dirname, '../frontend/dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

// On the PC only this computer may connect, because Taniya can control it
const HOST = process.platform === 'win32' ? '127.0.0.1' : undefined;

app.listen(PORT, HOST, () => {
  console.log(`AV JARVIS Backend running on http://localhost:${PORT}`);
  initWhatsappBot();
  startInstagramPoller();
  startKeepAwake();
  startMorningBrief();
});
