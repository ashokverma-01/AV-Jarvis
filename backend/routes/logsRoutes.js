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

// Real counts for the last 7 days including today, one bucket per IST day, plus all-time totals.
// Nothing here is made up: every number is counted from the stored records.
router.get('/activity', async (req, res, next) => {
  try {
    const DAYS = 7;
    const DAY_MS = 24 * 3600 * 1000;
    const IST_MS = 5.5 * 3600 * 1000; // the server runs on UTC, so days are cut at IST midnight by hand
    const today = Math.floor((Date.now() + IST_MS) / DAY_MS) * DAY_MS - IST_MS;
    const firstDay = today - (DAYS - 1) * DAY_MS;
    const since = new Date(firstDay);
    const buckets = Array.from({ length: DAYS }, (_, i) => ({
      start: firstDay + i * DAY_MS,
      chats: 0,
      replies: 0,
      conversations: 0,
      actions: 0,
      memories: 0,
    }));
    const indexOf = (time) => {
      const i = Math.floor((new Date(time).getTime() - firstDay) / DAY_MS);
      return i < DAYS ? i : -1;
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
      const activeDays = new Set(); // a conversation counts once on each day it was used
      for (const msg of conv.messages || []) {
        if (!msg.createdAt || new Date(msg.createdAt) < since) continue;
        const i = indexOf(msg.createdAt);
        if (i < 0) continue;
        activeDays.add(i);
        if (msg.role === 'user') buckets[i].chats += 1;
        if (msg.role === 'assistant') buckets[i].replies += 1;
      }
      activeDays.forEach((i) => { buckets[i].conversations += 1; });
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
      days: DAYS,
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
