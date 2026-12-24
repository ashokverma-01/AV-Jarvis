const { exec, execFile, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const AuditLog = require('../models/AuditLog');
const { getDesktopFolder } = require('./resumeService');

const ALLOWED_APPS = {
  chrome: 'start chrome',
  notepad: 'start notepad',
  calculator: 'start calc',
  calc: 'start calc',
  vscode: 'start code',
  code: 'start code',
  explorer: 'start explorer',
  settings: 'start ms-settings:',
};

function runCommand(cmd) {
  if (process.platform !== 'win32') {
    return Promise.resolve({ skippedOnCloud: true });
  }
  return new Promise((resolve, reject) => {
    // stdio is ignored because exec would wait until the opened app is closed again
    const child = spawn(cmd, { shell: true, windowsHide: true, stdio: 'ignore' });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve({ skippedOnCloud: false });
      else reject(new Error(`Could not run "${cmd}" (exit code ${code}).`));
    });
  });
}

// No shell here: a URL can come from the AI, and inside `exec` it could run extra commands.
function openInBrowser(url) {
  if (process.platform !== 'win32') {
    return Promise.resolve({ skippedOnCloud: true });
  }
  const safeUrl = new URL(url).href;
  return new Promise((resolve, reject) => {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', safeUrl], { windowsHide: true }, (error) => {
      if (error) reject(error);
      else resolve({ skippedOnCloud: false });
    });
  });
}

async function openWebsite(url) {
  if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) {
    await AuditLog.create({ action: 'open_website', target: String(url), status: 'blocked', details: 'Invalid URL scheme' });
    return { success: false, message: 'Only http:// or https:// URLs are allowed.' };
  }

  await openInBrowser(url);
  await AuditLog.create({ action: 'open_website', target: url, status: 'success' });
  return { success: true, message: `Opened website: ${url}`, url };
}

async function openApplication(appName) {
  const key = String(appName || '').toLowerCase().trim();
  const cmd = ALLOWED_APPS[key];

  if (!cmd) {
    await AuditLog.create({ action: 'open_application', target: key, status: 'blocked', details: 'App not in allowlist' });
    return {
      success: false,
      message: `Application "${appName}" is not in the approved list. Allowed: ${Object.keys(ALLOWED_APPS).join(', ')}`,
    };
  }

  await runCommand(cmd);
  await AuditLog.create({ action: 'open_application', target: key, status: 'success' });
  return { success: true, message: `Opened application: ${key}` };
}

async function searchFiles(query, folder = 'Desktop') {
  const userHome = process.env.USERPROFILE || 'C:\\Users';
  const baseDir = folder === 'Desktop' ? await getDesktopFolder() : path.join(userHome, folder);

  if (!fs.existsSync(baseDir)) {
    return { success: false, message: `Folder not found: ${baseDir}` };
  }

  const matches = [];
  const entries = fs.readdirSync(baseDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.toLowerCase().includes(String(query || '').toLowerCase())) {
      matches.push(path.join(baseDir, entry.name));
    }
    if (matches.length >= 10) break;
  }

  await AuditLog.create({ action: 'search_files', target: `${folder}:${query}`, status: 'success', details: `Found ${matches.length}` });
  return { success: true, matches };
}

async function googleSearch(query) {
  const url = `https://www.google.com/search?q=${encodeURIComponent(String(query || '').trim())}`;
  await openInBrowser(url);
  await AuditLog.create({ action: 'google_search', target: query, status: 'success' });
  return { success: true, message: `Searched Google for: ${query}`, url };
}

async function youtubeSearch(query) {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(String(query || '').trim())}`;
  await openInBrowser(url);
  await AuditLog.create({ action: 'youtube_search', target: query, status: 'success' });
  return { success: true, message: `Searched YouTube for: ${query}`, url };
}

async function openCalendar(eventTitle = '') {
  const url = eventTitle
    ? `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(eventTitle)}`
    : 'https://calendar.google.com/';
  await openInBrowser(url);
  await AuditLog.create({ action: 'open_calendar', target: eventTitle || 'calendar', status: 'success' });
  return { success: true, message: eventTitle ? `Opened Calendar to schedule: ${eventTitle}` : 'Opened Google Calendar.', url };
}

async function sendWhatsappMessage(phoneOrName, message) {
  const { sendViaWhatsappBot } = require('../integrations/whatsappBot');
  const botResult = await sendViaWhatsappBot(phoneOrName, message).catch(() => null);
  if (botResult) {
    await AuditLog.create({
      action: 'whatsapp_message',
      target: String(phoneOrName),
      status: botResult.success ? 'success' : 'error',
    });
    return botResult;
  }

  const cleanPhone = String(phoneOrName || '').replace(/[^\d]/g, '');
  if (!cleanPhone) {
    return { success: false, message: 'Valid phone number with country code is required (e.g., 919876543210).' };
  }
  const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(String(message || ''))}`;
  await openInBrowser(url);
  await AuditLog.create({ action: 'whatsapp_message', target: cleanPhone, status: 'success' });
  return { success: true, message: `Opened WhatsApp chat for ${cleanPhone} with your message ready to send.`, url };
}

async function readClipboard() {
  if (process.platform !== 'win32') {
    return { success: false, message: 'Clipboard access is only available on local Windows 11.' };
  }
  return new Promise((resolve) => {
    exec('powershell -NoProfile -Command "Get-Clipboard"', { windowsHide: true }, async (error, stdout) => {
      if (error) {
        resolve({ success: false, message: 'Could not read clipboard.' });
        return;
      }
      await AuditLog.create({ action: 'read_clipboard', target: 'clipboard', status: 'success' });
      resolve({ success: true, content: stdout.trim() || '(Clipboard is empty)' });
    });
  });
}

async function takeScreenshot() {
  if (process.platform !== 'win32') {
    return { success: false, message: 'Screenshots are only available on local Windows 11.' };
  }
  const filePath = path.join(await getDesktopFolder(), `jarvis-screenshot-${Date.now()}.png`);
  const psScript = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size); $bmp.Save($env:TANIYA_FILE);`;
  return new Promise((resolve) => {
    exec(`powershell -NoProfile -Command "${psScript}"`, { windowsHide: true, env: { ...process.env, TANIYA_FILE: filePath } }, async (error) => {
      if (error) {
        resolve({ success: false, message: 'Could not capture screenshot.' });
        return;
      }
      await AuditLog.create({ action: 'take_screenshot', target: filePath, status: 'success' });
      resolve({ success: true, message: `Screenshot saved to ${filePath}` });
    });
  });
}

module.exports = {
  openWebsite,
  openApplication,
  searchFiles,
  googleSearch,
  youtubeSearch,
  openCalendar,
  sendWhatsappMessage,
  readClipboard,
  takeScreenshot,
};
