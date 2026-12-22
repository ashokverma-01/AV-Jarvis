const express = require('express');
const Reminder = require('../models/Reminder');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const reminders = await Reminder.find().sort({ scheduledAt: 1 }).limit(30);
    res.json({ reminders });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { title, scheduledAt, type = 'reminder', payload = {} } = req.body;
    if (!title || !scheduledAt) {
      return res.status(400).json({ message: 'title and scheduledAt are required' });
    }
    const reminder = await Reminder.create({ title, scheduledAt, type, payload });
    res.status(201).json({ reminder });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
