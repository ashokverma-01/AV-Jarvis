const mongoose = require('mongoose');

const reminderSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    type: { type: String, enum: ['reminder', 'email'], default: 'reminder' },
    scheduledAt: { type: Date, required: true },
    status: { type: String, enum: ['pending', 'completed'], default: 'pending' },
    payload: { type: Object, default: {} },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Reminder', reminderSchema);
