// More PC skills for AV sir's own Windows PC. Every function here refuses to run anywhere else.
// Anything that can lose work or data needs confirmed === true, which the AI sets only after AV sir said yes.
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const AuditLog = require('../models/AuditLog');
const { runPowerShell } = require('./pcControlService');
const { getDesktopFolder } = require('./resumeService');

const NOT_ON_PC = { success: false, message: 'This only works when Taniya runs on the Windows PC.' };
const SAFE_FOLDERS = ['Desktop', 'Documents', 'Downloads'];
const SAFE_NAME = /^[^\\/:*?"<>|]{1,120}$/;

async function log(action, target, success) {
  await AuditLog.create({ action, target: String(target).slice(0, 200), status: success ? 'success' : 'error' }).catch(() => {});
}

function run(file, args) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true, timeout: 15000 }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

async function folderPath(name = 'Desktop') {
  const folder = SAFE_FOLDERS.find((f) => f.toLowerCase() === String(name || 'Desktop').trim().toLowerCase());
  if (!folder) return null;
  if (folder === 'Desktop') return getDesktopFolder();
  return path.join(process.env.USERPROFILE || os.homedir(), folder);
}

// Walks only the three user folders, two levels deep, and matches every word of the name
function findItems(words, roots) {
  const matches = [];
  const queue = roots.map((dir) => ({ dir, depth: 0 }));
  let seen = 0;
  while (queue.length && seen < 4000) {
    const { dir, depth } = queue.shift();
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      seen += 1;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (words.every((w) => entry.name.toLowerCase().includes(w))) matches.push(full);
      if (entry.isDirectory() && depth < 2) queue.push({ dir: full, depth: depth + 1 });
    }
  }
  return matches;
}

async function userRoots() {
  const roots = [];
  for (const f of SAFE_FOLDERS) {
    const p = await folderPath(f);
    if (p && fs.existsSync(p)) roots.push(p);
  }
  return roots;
}

async function findOne(name) {
  const words = String(name || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { error: 'Say the file or folder name.' };
  const matches = findItems(words, await userRoots());
  const exact = matches.filter((m) => path.basename(m).toLowerCase() === words.join(' ') || path.parse(m).name.toLowerCase() === words.join(' '));
  const pick = exact.length ? exact : matches;
  if (!pick.length) return { error: `No file or folder named "${name}" in Desktop, Documents or Downloads.` };
  if (pick.length > 1) return { choices: pick.slice(0, 5).map((m) => path.basename(m)) };
  return { path: pick[0] };
}

function insideSafeFolder(target) {
  return userRoots().then((roots) => roots.some((r) => target.toLowerCase().startsWith(r.toLowerCase() + path.sep)));
}

// ---- Power and screen ----
async function lockScreen() {
  if (process.platform !== 'win32') return NOT_ON_PC;
  await run('rundll32.exe', ['user32.dll,LockWorkStation']);
  await log('lock_screen', 'pc', true);
  return { success: true, message: 'Screen lock kar diya.' };
}

async function sleepPc(confirmed) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  if (confirmed !== true) return { success: false, message: 'Pehle AV sir se haan puchna hai: PC sleep me jayega.' };
  await run('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']);
  await log('sleep_pc', 'pc', true);
  return { success: true, message: 'PC sleep mode me ja raha hai.' };
}

// Shutdown and restart wait 30 seconds, so they can be cancelled with cancel_shutdown
async function powerPc(action, confirmed) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  if (!['shutdown', 'restart'].includes(action)) return { success: false, message: 'Say shutdown or restart.' };
  if (confirmed !== true) {
    return { success: false, message: `Pehle AV sir se haan puchna hai: PC ${action} hoga, 30 second me.` };
  }
  spawn('shutdown', [action === 'restart' ? '/r' : '/s', '/t', '30', '/c', 'Taniya ne PC band karne ko kaha hai'], { windowsHide: true, stdio: 'ignore', detached: true }).unref();
  await log(`pc_${action}`, 'pc', true);
  return { success: true, message: `PC 30 second me ${action === 'restart' ? 'restart' : 'band'} hoga. Rokna ho to bolo.` };
}

async function cancelShutdown() {
  if (process.platform !== 'win32') return NOT_ON_PC;
  await run('shutdown', ['/a']).catch(() => {});
  await log('cancel_shutdown', 'pc', true);
  return { success: true, message: 'Shutdown ya restart cancel kar diya.' };
}

// ---- Status ----
async function systemStatus() {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const script = `
$os = Get-CimInstance Win32_OperatingSystem
$cpu = [math]::Round(((Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average), 0)
$disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
$bat = Get-CimInstance Win32_Battery | Select-Object -First 1
@{
  ramUsedPct = [math]::Round((1 - $os.FreePhysicalMemory / $os.TotalVisibleMemorySize) * 100, 0)
  ramTotalGB = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
  cpuPct = $cpu
  diskFreeGB = [math]::Round($disk.FreeSpace / 1GB, 1)
  diskTotalGB = [math]::Round($disk.Size / 1GB, 1)
  batteryPct = if ($bat) { $bat.EstimatedChargeRemaining } else { $null }
  onBattery = if ($bat) { $bat.BatteryStatus -eq 1 } else { $null }
  uptimeHours = [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 1)
} | ConvertTo-Json -Compress`;
  try {
    const result = await runPowerShell(script, {}, 30000);
    await log('system_status', 'pc', true);
    return { success: true, ...result };
  } catch (error) {
    return { success: false, message: `System ki jaankari nahi mili. ${error.message}` };
  }
}

async function wifiStatus() {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const out = await run('netsh', ['wlan', 'show', 'interfaces']).catch(() => '');
  if (!out) return { success: false, message: 'Wi-Fi ki jaankari nahi mili (shayad Wi-Fi adapter nahi hai).' };
  const pick = (label) => (out.match(new RegExp(`^\\s*${label}\\s*:\\s*(.+)$`, 'mi')) || [])[1]?.trim();
  return { success: true, state: pick('State'), network: pick('SSID'), signal: pick('Signal') };
}

async function runningApps() {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const script = `Get-Process | Where-Object { $_.MainWindowTitle -ne '' } | Sort-Object WorkingSet64 -Descending | Select-Object -First 15 | ForEach-Object { @{ name = $_.ProcessName; title = $_.MainWindowTitle } } | ConvertTo-Json -Compress`;
  try {
    const result = await runPowerShell(script, {}, 20000);
    const list = Array.isArray(result) ? result : result ? [result] : [];
    return { success: true, apps: list.map((a) => `${a.name}: ${a.title}`) };
  } catch (error) {
    return { success: false, message: `Chalu apps ki list nahi mili. ${error.message}` };
  }
}

// ---- Files and folders (only Desktop, Documents, Downloads) ----
async function createFolder(name, where) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const base = await folderPath(where);
  if (!base) return { success: false, message: 'Folder Desktop, Documents ya Downloads me hi banaya ja sakta hai.' };
  const clean = String(name || '').trim();
  if (!SAFE_NAME.test(clean) || clean === '.' || clean === '..') return { success: false, message: 'Folder ka naam theek nahi hai.' };
  const target = path.join(base, clean);
  if (fs.existsSync(target)) return { success: false, message: `"${clean}" naam ka folder pehle se hai.` };
  fs.mkdirSync(target);
  await log('create_folder', target, true);
  return { success: true, message: `Folder "${clean}" ban gaya ${where || 'Desktop'} par.` };
}

async function fileInfo(name) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const found = await findOne(name);
  if (found.error || found.choices) return { success: false, ...found };
  const stat = fs.statSync(found.path);
  const sizeMB = stat.isDirectory() ? null : Math.round((stat.size / 1048576) * 10) / 10;
  return { success: true, name: path.basename(found.path), type: stat.isDirectory() ? 'folder' : 'file', sizeMB, modified: stat.mtime.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) };
}

async function renameItem(name, newName) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const clean = String(newName || '').trim();
  if (!SAFE_NAME.test(clean)) return { success: false, message: 'Naya naam theek nahi hai.' };
  const found = await findOne(name);
  if (found.error || found.choices) return { success: false, ...found };
  const target = path.join(path.dirname(found.path), clean);
  if (fs.existsSync(target)) return { success: false, message: `"${clean}" naam ka kuch pehle se hai.` };
  fs.renameSync(found.path, target);
  await log('rename_item', `${path.basename(found.path)} -> ${clean}`, true);
  return { success: true, message: `Naam badal kar "${clean}" kar diya.` };
}

async function copyFile(name, where) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const dest = await folderPath(where);
  if (!dest) return { success: false, message: 'Copy sirf Desktop, Documents ya Downloads me ho sakti hai.' };
  const found = await findOne(name);
  if (found.error || found.choices) return { success: false, ...found };
  if (fs.statSync(found.path).isDirectory()) return { success: false, message: 'Folder copy abhi nahi hota, sirf file.' };
  let target = path.join(dest, path.basename(found.path));
  for (let i = 2; fs.existsSync(target); i += 1) {
    target = path.join(dest, `${path.parse(found.path).name} (${i})${path.extname(found.path)}`);
  }
  fs.copyFileSync(found.path, target);
  await log('copy_file', target, true);
  return { success: true, message: `Copy ban gayi: ${path.basename(target)}` };
}

// Goes to the Recycle Bin, never a permanent delete. Still needs a yes first.
async function deleteItem(name, confirmed) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  if (confirmed !== true) return { success: false, message: 'Pehle AV sir se haan puchna hai: ye file Recycle Bin me jayegi.' };
  const found = await findOne(name);
  if (found.error || found.choices) return { success: false, ...found };
  if (!(await insideSafeFolder(found.path))) return { success: false, message: 'Ye jagah surakshit nahi hai.' };
  const isFolder = fs.statSync(found.path).isDirectory();
  const script = `Add-Type -AssemblyName Microsoft.VisualBasic; if ($env:TANIYA_DIR -eq 'true') { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($env:TANIYA_PATH, 'OnlyErrorDialogs', 'SendToRecycleBin') } else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($env:TANIYA_PATH, 'OnlyErrorDialogs', 'SendToRecycleBin') }; @{ ok = $true } | ConvertTo-Json -Compress`;
  await runPowerShell(script, { TANIYA_PATH: found.path, TANIYA_DIR: String(isFolder) }, 60000);
  await log('delete_item', found.path, true);
  return { success: true, message: `"${path.basename(found.path)}" Recycle Bin me bhej diya.` };
}

// ---- Media and typing ----
const MEDIA_KEYS = { play_pause: 0xb3, next: 0xb0, previous: 0xb1 };
async function mediaControl(action) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const key = MEDIA_KEYS[action];
  if (!key) return { success: false, message: 'Say play_pause, next or previous.' };
  const script = `Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class MediaKeys { [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra); }'; [MediaKeys]::keybd_event([byte]$env:TANIYA_VK, 0, 0, [UIntPtr]::Zero); [MediaKeys]::keybd_event([byte]$env:TANIYA_VK, 0, 2, [UIntPtr]::Zero); @{ ok = $true } | ConvertTo-Json -Compress`;
  await runPowerShell(script, { TANIYA_VK: String(key) }, 20000);
  await log(`media_${action}`, 'pc', true);
  return { success: true, message: action === 'play_pause' ? 'Play ya pause kar diya.' : action === 'next' ? 'Agla gaana.' : 'Pichla gaana.' };
}

// Types into whichever window is in front right now, so AV sir must have the right app open
async function typeText(text) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const raw = String(text || '');
  if (!raw.trim()) return { success: false, message: 'Kya likhna hai, bataiye.' };
  if (raw.length > 300) return { success: false, message: 'Itna lamba text nahi likh sakti, 300 letters tak.' };
  const escaped = raw.replace(/[+^%~(){}[\]]/g, (c) => `{${c}}`);
  await runPowerShell(`Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait($env:TANIYA_TEXT); @{ ok = $true } | ConvertTo-Json -Compress`, { TANIYA_TEXT: escaped }, 20000);
  await log('type_text', raw.slice(0, 60), true);
  return { success: true, message: 'Likh diya, jo window khuli thi usme.' };
}

// ---- Apps from the Start menu (only apps already installed) ----
async function startMenuShortcuts() {
  const roots = [
    path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
  ];
  const found = [];
  const queue = roots.map((dir) => ({ dir, depth: 0 }));
  while (queue.length && found.length < 3000) {
    const { dir, depth } = queue.shift();
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory() && depth < 3) queue.push({ dir: full, depth: depth + 1 });
      else if (entry.name.toLowerCase().endsWith('.lnk')) found.push(full);
    }
  }
  return found;
}

async function openInstalledApp(name) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const words = String(name || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { success: false, message: 'Kaunsa app kholna hai?' };
  const matches = (await startMenuShortcuts()).filter((file) => {
    const base = path.parse(file).name.toLowerCase();
    return words.every((w) => base.includes(w));
  });
  if (!matches.length) return { success: false, message: `"${name}" naam ka installed app nahi mila.` };
  if (matches.length > 1) {
    return { success: false, message: 'Kai apps mile, konsa kholun?', choices: matches.slice(0, 5).map((m) => path.parse(m).name) };
  }
  const child = spawn('explorer.exe', [matches[0]], { stdio: 'ignore', detached: true });
  child.on('error', () => {});
  child.unref();
  await log('open_installed_app', path.parse(matches[0]).name, true);
  return { success: true, message: `${path.parse(matches[0]).name} khol diya.` };
}

module.exports = {
  lockScreen,
  sleepPc,
  powerPc,
  cancelShutdown,
  systemStatus,
  wifiStatus,
  runningApps,
  createFolder,
  fileInfo,
  renameItem,
  copyFile,
  deleteItem,
  mediaControl,
  typeText,
  openInstalledApp,
};
