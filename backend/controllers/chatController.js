const Conversation = require('../models/Conversation');
const { generateChatReply } = require('../services/openaiService');

async function sendMessage(req, res, next) {
  try {
    const {
      message,
      sessionId = 'default',
      model = 'gpt-4o-mini',
      imageBase64,
      personality = 'friendly',
    } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400);
      throw new Error('Message is required.');
    }

    let conversation = await Conversation.findOne({ sessionId });
    if (!conversation) {
      conversation = new Conversation({ sessionId, model, messages: [] });
    }

    conversation.messages.push({ role: 'user', content: message.trim() });

    const { reply, openUrl } = await generateChatReply({
      messages: conversation.messages,
      model,
      imageBase64,
      personality,
    });

    conversation.messages.push({ role: 'assistant', content: reply });
    conversation.save().catch(() => {});

    res.status(200).json({
      reply,
      openUrl,
      sessionId,
      model,
    });
  } catch (error) {
    next(error);
  }
}

async function getHistory(req, res, next) {
  try {
    const { sessionId = 'default' } = req.query;
    const conversation = await Conversation.findOne({ sessionId });
    res.status(200).json({
      sessionId,
      messages: conversation ? conversation.messages : [],
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { sendMessage, getHistory };
