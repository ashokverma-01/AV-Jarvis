const express = require('express');
const AuditLog = require('../models/AuditLog');
const Conversation = require('../models/Conversation');
const Memory = require('../models/Memory');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(30);
    res.json({ logs });
  } catch (error) {
    next(error);
  }
});

// Real counts for the last 24 hours, one bucket per hour (IST), plus all-time totals.
// Nothing here is made up: every number is counted from the stored records.
router.get('/activity', async (req, res, next) => {
  try {
    const HOURS = 24;
    const now = Date.now();
    const since = new Date(now - HOURS * 3600 * 1000);
    const buckets = Array.from({ length: HOURS }, (_, i) => {
      const start = new Date(now - (HOURS - 1 - i) * 3600 * 1000);
      start.setMinutes(0, 0, 0);
      return { start: start.getTime(), chats: 0, replies: 0, actions: 0, memories: 0 };
    });
    const indexOf = (time) => {
      const hourStart = new Date(time).setMinutes(0, 0, 0);
      return buckets.findIndex((b) => b.start === hourStart);
    };

    const [conversations, actions, memories, totalChats, totalMemories, totalActions, totalConversations] =
      await Promise.all([
        Conversation.find({ 'messages.createdAt': { $gte: since } }, { messages: 1 }).lean(),
        AuditLog.find({ createdAt: { $gte: since } }, { createdAt: 1 }).lean(),
        Memory.find({ createdAt: { $gte: since } }, { createdAt: 1 }).lean(),
        Conversation.aggregate([{ $unwind: '$messages' }, { $match: { 'messages.role': 'user' } }, { $count: 'n' }]),
        Memory.countDocuments(),
        AuditLog.countDocuments(),
        Conversation.countDocuments(),
      ]);

    for (const conv of conversations) {
      for (const msg of conv.messages || []) {
        if (!msg.createdAt || new Date(msg.createdAt) < since) continue;
        const i = indexOf(msg.createdAt);
        if (i < 0) continue;
        if (msg.role === 'user') buckets[i].chats += 1;
        if (msg.role === 'assistant') buckets[i].replies += 1;
      }
    }
    for (const item of actions) {
      const i = indexOf(item.createdAt);
      if (i >= 0) buckets[i].actions += 1;
    }
    for (const item of memories) {
      const i = indexOf(item.createdAt);
      if (i >= 0) buckets[i].memories += 1;
    }

    res.json({
      hours: HOURS,
      buckets: buckets.map((b) => ({ ...b, start: new Date(b.start).toISOString() })),
      totals: {
        chatMessages: totalChats[0]?.n || 0,
        conversations: totalConversations,
        memoriesSaved: totalMemories,
        pcActions: totalActions,
      },
      note: 'Counted from stored chats, memories and PC action logs.',
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
