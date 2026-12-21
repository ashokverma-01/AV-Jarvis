require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { connectDB } = require('./config/db');
const healthRoutes = require('./routes/healthRoutes');
const chatRoutes = require('./routes/chatRoutes');
const gmailRoutes = require('./routes/gmailRoutes');
const ttsRoutes = require('./routes/ttsRoutes');
const memoryRoutes = require('./routes/memoryRoutes');
const logsRoutes = require('./routes/logsRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();
const PORT = process.env.PORT || 5000;

connectDB();

app.use(helmet());
app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json({ limit: '5mb' }));

app.use('/api/health', healthRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/gmail', gmailRoutes);
app.use('/api/tts', ttsRoutes);
app.use('/api/memories', memoryRoutes);
app.use('/api/logs', logsRoutes);

app.use(notFound);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`AV JARVIS Backend running on http://localhost:${PORT}`);
});
