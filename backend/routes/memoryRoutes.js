const express = require('express');
const Memory = require('../models/Memory');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const memories = await Memory.find().sort({ updatedAt: -1 }).limit(50);
    res.json({ memories });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { key, value, category = 'preference' } = req.body;
    if (!key || !value) {
      return res.status(400).json({ message: 'Key and value are required' });
    }
    const memory = await Memory.create({ key, value, category });
    res.status(201).json({ memory });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await Memory.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
