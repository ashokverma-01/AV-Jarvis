// Live weather from Open-Meteo (free, no API key). Default place is Behror; any city can be looked up.
const AuditLog = require('../models/AuditLog');

const DEFAULT = { name: 'Behror', lat: 27.8861, lon: 76.2825 };
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map();

const CODES = {
  0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast',
  45: 'foggy', 48: 'foggy', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle',
  61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain',
  71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains',
  80: 'light rain showers', 81: 'rain showers', 82: 'heavy rain showers',
  85: 'snow showers', 86: 'snow showers',
  95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with hail',
};

async function geocode(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`geocode HTTP ${res.status}`);
  const data = await res.json();
  const hit = data.results && data.results[0];
  if (!hit) return null;
  const place = [hit.name, hit.admin1, hit.country].filter(Boolean).join(', ');
  return { name: place, lat: hit.latitude, lon: hit.longitude };
}

async function getWeather(city) {
  const wanted = (city || '').trim();
  const key = wanted.toLowerCase() || 'behror';
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.data;

  try {
    let place = DEFAULT;
    if (wanted) {
      const found = await geocode(wanted);
      if (!found) {
        return { success: false, message: `"${wanted}" naam ki jagah nahi mili.` };
      }
      place = found;
    }
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}`
      + `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m`
      + `&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FKolkata`;
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`forecast HTTP ${res.status}`);
    const d = await res.json();
    const c = d.current || {};
    const daily = d.daily || {};
    const data = {
      success: true,
      place: place.name,
      description: CODES[c.weather_code] || 'changing weather',
      tempC: Math.round(c.temperature_2m),
      feelsC: Math.round(c.apparent_temperature),
      humidity: c.relative_humidity_2m,
      windKmph: Math.round(c.wind_speed_10m),
      maxC: daily.temperature_2m_max ? Math.round(daily.temperature_2m_max[0]) : null,
      minC: daily.temperature_2m_min ? Math.round(daily.temperature_2m_min[0]) : null,
    };
    cache.set(key, { at: Date.now(), data });
    await AuditLog.create({ action: 'weather_read', target: place.name, status: 'success' }).catch(() => {});
    return data;
  } catch (error) {
    console.error('[Weather] failed:', error.message);
    await AuditLog.create({ action: 'weather_read', target: wanted || 'Behror', status: 'error' }).catch(() => {});
    return { success: false, message: 'Abhi mausam ki jaankari nahi mil payi, thodi der baad poochiye.' };
  }
}

module.exports = { getWeather };
