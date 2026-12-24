// Emails AV sir one brief every morning: new Instagram DMs, today's news, new gym leads and reminders.
const AuditLog = require('../models/AuditLog');
const Reminder = require('../models/Reminder');
const Lead = require('../models/Lead');
const { readInstagramMessages } = require('../services/instagramInboxService');
const { getNewsHeadlines } = require('./newsService');
const { sendEmail, getMyAddress, isGmailConnected } = require('./gmailService');

const BRIEF_HOUR = Number(process.env.MORNING_BRIEF_HOUR) || 7; // 7 AM IST
const CHECK_MS = 60 * 1000;

// Date/time parts in India time, so scheduling never drifts with the server's timezone.
function istParts(date = new Date()) {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(date).reduce((o, x) => ((o[x.type] = x.value), o), {});
  return { ymd: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}

function istDateOf(date) {
  return istParts(new Date(date)).ymd;
}

async function alreadySentToday() {
  const last = await AuditLog.findOne({ action: 'morning_brief', status: 'success' }).sort({ createdAt: -1 }).lean();
  return Boolean(last && istDateOf(last.createdAt) === istParts().ymd);
}

async function todaysReminders() {
  const todayYmd = istParts().ymd;
  const reminders = await Reminder.find({ type: 'reminder' }).sort({ scheduledAt: 1 }).lean().catch(() => []);
  return reminders
    .filter((r) => r.scheduledAt && istDateOf(r.scheduledAt) === todayYmd)
    .map((r) => {
      const time = new Date(r.scheduledAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
      return `- ${time}: ${r.title}`;
    });
}

async function newLeads() {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const leads = await Lead.find({ createdAt: { $gte: since } }).sort({ createdAt: -1 }).lean().catch(() => []);
  return leads.map((l) => `- ${l.name} (${l.phone})${l.interest ? ` — ${l.interest}` : ''}`);
}

// Builds the plain-text brief. Each part is best-effort: one failing part never blocks the rest.
async function buildBriefText() {
  const dateLabel = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const lines = [`Good morning AV sir! 🌅`, `Aaj ${dateLabel} ka brief:`, ''];

  const dms = await readInstagramMessages().catch(() => null);
  lines.push('📩 Instagram:');
  lines.push(dms ? dms : 'Koi nayi jaankari nahi.');
  lines.push('');

  const leads = await newLeads();
  lines.push('🏋️ Naye gym leads (24 ghante):');
  lines.push(leads.length ? leads.join('\n') : 'Koi naya lead nahi.');
  lines.push('');

  const news = await getNewsHeadlines().catch(() => ({ success: false }));
  lines.push('📰 Aaj ki khabrein:');
  if (news.success && news.headlines?.length) {
    lines.push(news.headlines.slice(0, 5).map((h) => `- ${h.title}${h.source ? ` (${h.source})` : ''}`).join('\n'));
  } else {
    lines.push('News abhi nahi mil payi.');
  }
  lines.push('');

  const reminders = await todaysReminders();
  lines.push('⏰ Aaj ke reminders:');
  lines.push(reminders.length ? reminders.join('\n') : 'Koi reminder nahi.');
  lines.push('');

  lines.push('— Taniya');
  return lines.join('\n');
}

async function sendMorningBrief() {
  if (!(await isGmailConnected())) {
    console.log('[MorningBrief] Gmail not connected; skipping today.');
    await AuditLog.create({ action: 'morning_brief', target: 'email', status: 'error', details: 'Gmail not connected' }).catch(() => {});
    return { success: false, message: 'Gmail not connected.' };
  }
  const who = await getMyAddress();
  if (!who.success || !who.email) {
    await AuditLog.create({ action: 'morning_brief', target: 'email', status: 'error', details: 'No address' }).catch(() => {});
    return { success: false, message: 'Could not read owner email.' };
  }
  const body = await buildBriefText();
  const dateLabel = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });
  const result = await sendEmail({ to: who.email, subject: `Taniya Morning Brief — ${dateLabel}`, body });
  await AuditLog.create({ action: 'morning_brief', target: who.email, status: result.success ? 'success' : 'error' }).catch(() => {});
  if (result.success) console.log(`[MorningBrief] Sent to ${who.email}.`);
  return result;
}

function startMorningBrief() {
  const tick = async () => {
    try {
      const { hour, minute } = istParts();
      // 5-minute window so a slow minute never misses it; the daily guard prevents repeats.
      if (hour === BRIEF_HOUR && minute < 5 && !(await alreadySentToday())) {
        await sendMorningBrief();
      }
    } catch (err) {
      console.error('[MorningBrief] tick error:', err.message);
    }
  };
  setInterval(tick, CHECK_MS);
  console.log(`[MorningBrief] Scheduled for ${BRIEF_HOUR}:00 IST daily.`);
}

module.exports = { startMorningBrief, sendMorningBrief, buildBriefText };
