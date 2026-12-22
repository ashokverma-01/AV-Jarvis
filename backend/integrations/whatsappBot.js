const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { generateChatReply } = require('../services/openaiService');

let botClient = null;

function initWhatsappBot() {
  if (process.platform !== 'win32' && process.env.ENABLE_WHATSAPP_BOT !== 'true') {
    return;
  }

  botClient = new Client({
    authStrategy: new LocalAuth({ dataPath: './.wwebjs_auth' }),
    puppeteer: { headless: true, args: ['--no-sandbox'] },
  });

  botClient.on('qr', (qr) => {
    console.log('\n[WhatsApp Bot] Scan this QR code with your WhatsApp:');
    qrcode.generate(qr, { small: true });
  });

  botClient.on('ready', () => {
    console.log('[WhatsApp Bot] Taniya WhatsApp Auto-Reply is READY!');
  });

  botClient.on('message', async (msg) => {
    try {
      if (msg.fromMe || msg.from.endsWith('@g.us') || msg.isStatus) return;
      if (!msg.body || !msg.body.trim()) return;

      const { reply } = await generateChatReply({
        messages: [{ role: 'user', content: msg.body.trim() }],
        personality: 'friendly',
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

module.exports = { initWhatsappBot };
