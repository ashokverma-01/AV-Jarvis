const mongoose = require('mongoose');

const memorySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    value: { type: String, required: true, trim: true },
    category: { type: String, default: 'preference' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Memory', memorySchema);
