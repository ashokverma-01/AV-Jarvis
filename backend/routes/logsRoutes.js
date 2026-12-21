const express = require('express');
const AuditLog = require('../models/AuditLog');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(30);
    res.json({ logs });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
