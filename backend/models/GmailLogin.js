const mongoose = require('mongoose');

// One document for the owner's Gmail login, shared by the PC and the website. The tokens are encrypted
const gmailLoginSchema = new mongoose.Schema(
  { _id: { type: String, default: 'owner' }, encryptedTokens: { type: String, required: true } },
  { timestamps: true }
);

module.exports = mongoose.model('GmailLogin', gmailLoginSchema);
