const mongoose = require('mongoose');

// A gym enquiry captured from a public chat (someone interested in joining AV Fitness).
const leadSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    interest: { type: String, trim: true, maxlength: 120, default: '' },
    channel: { type: String, trim: true, default: 'Instagram' },
    contacted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Lead', leadSchema);
