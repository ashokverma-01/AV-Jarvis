const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { generatePublicReply } = require('../services/openaiService');

let botClient = null;
let botReady = false;

// The library does not catch its own errors when the WhatsApp page reloads, which would stop the whole server
function keepServerAliveOnWhatsappErrors() {
  process.on('unhandledRejection', (error) => {
    if (!/whatsapp-web\.js|puppeteer/.test(error?.stack || '')) throw error;
    console.error('[WhatsApp Bot] Page error, Taniya keeps running:', error.message);
  });
}

function initWhatsappBot() {
  if (process.platform !== 'win32' && process.env.ENABLE_WHATSAPP_BOT !== 'true') {
    return;
  }

  keepServerAliveOnWhatsappErrors();
  botClient = new Client({
    authStrategy: new LocalAuth({ dataPath: './.wwebjs_auth' }),
    puppeteer: { headless: true, args: ['--no-sandbox'] },
  });

  botClient.on('qr', (qr) => {
    console.log('\n[WhatsApp Bot] Scan this QR code with your WhatsApp:');
    qrcode.generate(qr, { small: true });
  });

  botClient.on('ready', () => {
    botReady = true;
    console.log('[WhatsApp Bot] Taniya WhatsApp Auto-Reply is READY!');
  });

  botClient.on('message', async (msg) => {
    try {
      if (msg.fromMe || msg.from.endsWith('@g.us') || msg.isStatus) return;
      if (!msg.body || !msg.body.trim()) return;

      const { reply } = await generatePublicReply({
        messages: [{ role: 'user', content: msg.body.trim() }],
        channel: 'WhatsApp',
      });

      if (reply) {
        await msg.reply(reply);
      }
    } catch (error) {
      console.error('[WhatsApp Bot] Reply error:', error.message);
    }
  });

  botClient.initialize().catch((err) => {
    console.error('[WhatsApp Bot] Init error:', err.message);
  });
}

async function sendViaWhatsappBot(nameOrPhone, message) {
  if (!botClient || !botReady) {
    return null;
  }
  const cleanDigits = String(nameOrPhone || '').replace(/[^\d]/g, '');
  if (cleanDigits.length >= 10) {
    const withCountry = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
    const chatId = `${withCountry}@c.us`;
    await botClient.sendMessage(chatId, message);
    return { success: true, message: `Sent WhatsApp message to ${withCountry}: "${message}"` };
  }

  const contacts = await botClient.getContacts();
  const query = String(nameOrPhone || '').toLowerCase().trim();
  const match = contacts.find(
    (c) => (c.name && c.name.toLowerCase().includes(query)) || (c.pushname && c.pushname.toLowerCase().includes(query))
  );

  if (!match) {
    return { success: false, message: `Could not find "${nameOrPhone}" in WhatsApp contacts.` };
  }

  await botClient.sendMessage(match.id._serialized, message);
  return { success: true, message: `Sent WhatsApp message to ${match.name || match.pushname}: "${message}"` };
}

module.exports = { initWhatsappBot, sendViaWhatsappBot };
