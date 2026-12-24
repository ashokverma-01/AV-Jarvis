// Gives Taniya today's news headlines from Google News (free, no key needed). Owner chat only.
const AuditLog = require('../models/AuditLog');

const TOP_FEED = 'https://news.google.com/rss?hl=hi&gl=IN&ceid=IN:hi';
const CACHE_MS = 5 * 60 * 1000; // same topic is reused for 5 minutes
const MAX_ITEMS = 6;
const cache = new Map();

function decode(text) {
  return String(text)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function timeAgo(dateStr) {
  const minutes = Math.round((Date.now() - new Date(dateStr).getTime()) / 60000);
  if (!(minutes >= 0)) return '';
  if (minutes < 60) return `${minutes} minute pehle`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ghante pehle`;
  return `${Math.round(hours / 24)} din pehle`;
}

async function fetchHeadlines(topic) {
  const key = (topic || '').toLowerCase().trim();
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.items;

  const url = key
    ? `https://news.google.com/rss/search?q=${encodeURIComponent(key)}&hl=hi&gl=IN&ceid=IN:hi`
    : TOP_FEED;
  // Google News sometimes answers 429 (busy); one short retry usually clears it
  let response;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok || response.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  if (!response.ok) throw new Error(`Google News returned HTTP ${response.status}`);
  const xml = await response.text();

  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
    .slice(0, MAX_ITEMS)
    .map((match) => {
      const block = match[1];
      const rawTitle = decode((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
      const source = decode((block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '');
      // Google appends " - Source" to each headline; drop it so the source is not repeated
      const title =
        source && rawTitle.endsWith(`- ${source}`)
          ? rawTitle.slice(0, rawTitle.length - source.length - 2).trim()
          : rawTitle;
      const when = timeAgo((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '');
      return { title, source, when };
    })
    .filter((item) => item.title);

  cache.set(key, { at: Date.now(), items });
  return items;
}

// Returns headlines for the AI to read out; never invents news
async function getNewsHeadlines(topic) {
  const label = topic ? `topic:${topic}` : 'top';
  try {
    const headlines = await fetchHeadlines(topic);
    await AuditLog.create({ action: 'news_read', target: label, status: 'success' }).catch(() => {});
    if (!headlines.length) {
      return { success: false, message: topic ? `"${topic}" par abhi koi khabar nahi mili.` : 'Abhi news nahi mil payi.' };
    }
    return { success: true, topic: topic || 'Aaj ki taaza khabar', headlines };
  } catch (error) {
    console.error('[News] Could not fetch headlines:', error.message);
    await AuditLog.create({ action: 'news_read', target: label, status: 'error' }).catch(() => {});
    return { success: false, message: 'Abhi news nahi mil payi, thodi der baad poochiye.' };
  }
}

module.exports = { getNewsHeadlines };
