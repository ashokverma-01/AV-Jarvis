// Render's free server sleeps after 15 minutes without a request, which also stops the inbox check.
// With a ping every 10 minutes it was still found asleep 9 minutes after a deploy, so stay well below.
const PING_INTERVAL_MS = 3 * 60 * 1000;
// The night pause (India time) keeps a month inside Render's 750 free hours for all services.
// .github/workflows/wake-server.yml wakes the server in the morning.
const NIGHT_START_HOUR = 3;
const NIGHT_END_HOUR = 10;

function isNight(date = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(date)
  );
  return hour >= NIGHT_START_HOUR && hour < NIGHT_END_HOUR;
}

async function pingSelf() {
  if (isNight()) return;
  try {
    const response = await fetch(`${process.env.RENDER_EXTERNAL_URL}/api/health`, {
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) console.error(`[Keep Awake] Health check returned HTTP ${response.status}.`);
  } catch (error) {
    console.error('[Keep Awake] Ping failed:', error.message);
  }
}

// RENDER_EXTERNAL_URL is set by Render itself, so this never runs on a local copy
function startKeepAwake() {
  if (!process.env.RENDER_EXTERNAL_URL || process.env.KEEP_AWAKE?.trim() === 'off') return;
  console.log('[Keep Awake] On, except 3-10 AM India time.');
  setTimeout(pingSelf, 30 * 1000);
  setInterval(pingSelf, PING_INTERVAL_MS);
}

module.exports = { startKeepAwake, pingSelf, isNight };
