const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const AuditLog = require('../models/AuditLog');
const { getDesktopFolder } = require('./resumeService');

const USER_FOLDERS = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Videos', 'Music'];
// Only files that are viewed, never programs or scripts
const OPENABLE_TYPES = new Set(
  ('.pdf .doc .docx .xls .xlsx .ppt .pptx .txt .csv .md .jpg .jpeg .png .gif .webp .bmp ' +
    '.mp3 .wav .m4a .mp4 .mkv .avi .mov .zip').split(' ')
);
const MAX_DEPTH = 3;
const MAX_ENTRIES = 5000;
const STEP = 10;

const NOT_ON_PC = { success: false, message: 'This only works when Taniya runs on the Windows PC.' };

const AUDIO_SCRIPT = `
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int a(); int b(); int c(); int d();
  int SetMasterVolumeLevelScalar(float level, IntPtr context);
  int e();
  int GetMasterVolumeLevelScalar(out float level);
  int f(); int g(); int h(); int i();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, IntPtr context);
  int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int context, IntPtr parameters, out IAudioEndpointVolume volume); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int a(); int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator { }
public static class Speaker {
  static IAudioEndpointVolume Get() {
    IMMDevice device; IAudioEndpointVolume volume;
    Marshal.ThrowExceptionForHR(((IMMDeviceEnumerator)new MMDeviceEnumerator()).GetDefaultAudioEndpoint(0, 1, out device));
    Guid id = typeof(IAudioEndpointVolume).GUID;
    Marshal.ThrowExceptionForHR(device.Activate(ref id, 23, IntPtr.Zero, out volume));
    return volume;
  }
  public static int Level {
    get { float level; Marshal.ThrowExceptionForHR(Get().GetMasterVolumeLevelScalar(out level)); return (int)Math.Round(level * 100); }
    set { Marshal.ThrowExceptionForHR(Get().SetMasterVolumeLevelScalar(value / 100f, IntPtr.Zero)); }
  }
  public static bool Mute {
    get { bool mute; Marshal.ThrowExceptionForHR(Get().GetMute(out mute)); return mute; }
    set { Marshal.ThrowExceptionForHR(Get().SetMute(value, IntPtr.Zero)); }
  }
}
'@
switch ($env:TANIYA_ACTION) {
  'mute' { [Speaker]::Mute = $true }
  'unmute' { [Speaker]::Mute = $false }
  'get' { }
  default {
    $level = [int]$env:TANIYA_VALUE
    if ($env:TANIYA_ACTION -eq 'up') { $level = [Speaker]::Level + $level }
    if ($env:TANIYA_ACTION -eq 'down') { $level = [Speaker]::Level - $level }
    [Speaker]::Level = [Math]::Max(0, [Math]::Min(100, $level))
    if ($env:TANIYA_ACTION -ne 'down') { [Speaker]::Mute = $false }
  }
}
@{ level = [Speaker]::Level; muted = [Speaker]::Mute } | ConvertTo-Json -Compress`;

const BRIGHTNESS_SCRIPT = `
$now = (Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness | Select-Object -First 1).CurrentBrightness
if ($env:TANIYA_ACTION -ne 'get') {
  $level = [int]$env:TANIYA_VALUE
  if ($env:TANIYA_ACTION -eq 'up') { $level = $now + $level }
  if ($env:TANIYA_ACTION -eq 'down') { $level = $now - $level }
  $now = [Math]::Max(5, [Math]::Min(100, $level))
  $screen = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods | Select-Object -First 1
  Invoke-CimMethod -InputObject $screen -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]1; Brightness = [byte]$now } | Out-Null
}
@{ level = [int]$now } | ConvertTo-Json -Compress`;

// Windows are asked to close, as with the X button, so unsaved work still gets its save question
const CLOSE_SCRIPT = `
$names = @{ calculator = 'CalculatorApp'; calc = 'CalculatorApp'; settings = 'SystemSettings'; vscode = 'Code'; 'vs code' = 'Code'; word = 'WINWORD'; excel = 'EXCEL'; powerpoint = 'POWERPNT'; edge = 'msedge' }
$query = $env:TANIYA_QUERY
$name = if ($names.ContainsKey($query)) { $names[$query] } else { $query }
if ($name -in 'CalculatorApp', 'SystemSettings') {
  $apps = @(Get-Process -Name $name -ErrorAction SilentlyContinue)
  $apps | Stop-Process
  return @{ closed = @($apps | ForEach-Object { $query }); waiting = @(); choices = @() } | ConvertTo-Json -Compress
}
$windows = @(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.ProcessName -notin 'explorer', 'Antigravity IDE' })
$found = @($windows | Where-Object { $_.ProcessName -eq $name })
if (-not $found) {
  $found = @($windows | Where-Object { $_.MainWindowTitle.ToLower().Contains($query) })
  if ($found.Count -gt 1) {
    return @{ closed = @(); waiting = @(); choices = @($found | ForEach-Object { $_.MainWindowTitle }) } | ConvertTo-Json -Compress
  }
}
$titles = @{}
foreach ($p in $found) { $titles[$p.Id] = $p.MainWindowTitle; [void]$p.CloseMainWindow() }
if ($found) { Start-Sleep -Milliseconds 1500 }
$waiting = @($found | Where-Object { $p = Get-Process -Id $_.Id -ErrorAction SilentlyContinue; $p -and $p.MainWindowHandle -ne 0 })
$waitingIds = @($waiting | ForEach-Object { $_.Id })
@{
  closed = @($found | Where-Object { $_.Id -notin $waitingIds } | ForEach-Object { $titles[$_.Id] })
  waiting = @($waiting | ForEach-Object { $titles[$_.Id] })
  choices = @()
} | ConvertTo-Json -Compress`;

// Values from the AI go in as environment variables, so they can never run as commands
function runPowerShell(script, variables, timeoutMs = 20000) {
  const encoded = Buffer.from(
    `$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; [Console]::OutputEncoding = [Text.Encoding]::UTF8\n${script}`,
    'utf16le'
  ).toString('base64');
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
      { windowsHide: true, timeout: timeoutMs, env: { ...process.env, ...variables } },
      (error, stdout) => {
        if (error) return reject(new Error('Windows could not do this.'));
        try {
          return resolve(JSON.parse(stdout));
        } catch {
          return reject(new Error('Windows gave an unexpected answer.'));
        }
      }
    );
  });
}

async function log(action, target, success) {
  await AuditLog.create({ action, target: String(target), status: success ? 'success' : 'error' }).catch(() => {});
}

function getLevelVariables(action, value) {
  const number = Number(value);
  const hasNumber = value !== undefined && value !== null && value !== '' && Number.isFinite(number);
  if (action === 'set' && !hasNumber) return null;
  const amount = hasNumber ? Math.round(Math.min(100, Math.abs(number))) : STEP;
  return { TANIYA_ACTION: action, TANIYA_VALUE: String(amount) };
}

async function changeLevel(kind, script, actions, action, value) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const variables = actions.includes(action) && getLevelVariables(action, value);
  if (!variables) return { success: false, message: `Say up, down or an exact ${kind} from 0 to 100.` };
  try {
    const result = await runPowerShell(script, variables);
    await log(`${kind}_${action}`, result.level, true);
    return { success: true, ...result };
  } catch (error) {
    await log(`${kind}_${action}`, value, false);
    return { success: false, message: `Could not change the ${kind}. ${error.message}` };
  }
}

const controlVolume = (action, value) =>
  changeLevel('volume', AUDIO_SCRIPT, ['get', 'set', 'up', 'down', 'mute', 'unmute'], action, value);
const controlBrightness = (action, value) =>
  changeLevel('brightness', BRIGHTNESS_SCRIPT, ['get', 'set', 'up', 'down'], action, value);

async function closeWindow(name) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const query = String(name || '').toLowerCase().trim();
  if (query.length < 3) return { success: false, message: 'Say which app or file to close.' };
  try {
    const { closed, waiting, choices } = await runPowerShell(CLOSE_SCRIPT, { TANIYA_QUERY: query });
    await log('close_window', query, closed.length > 0);
    if (choices.length) return { success: false, message: 'Several windows match. Ask which one.', choices };
    if (waiting.length) return { success: false, message: 'Still open, probably asking to save. The user must answer it.', waiting };
    if (!closed.length) return { success: false, message: `No open window found for "${name}".` };
    return { success: true, closed };
  } catch (error) {
    return { success: false, message: `Could not close it. ${error.message}` };
  }
}

function findFiles(words, desktop) {
  const home = process.env.USERPROFILE || '';
  const folders = new Set([desktop, ...USER_FOLDERS.map((folder) => path.join(home, folder))]);
  const queue = [...folders].map((dir) => ({ dir, depth: 1 }));
  const matches = [];
  let seen = 0;
  while (queue.length && seen < MAX_ENTRIES) {
    const { dir, depth } = queue.shift();
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue; // missing or protected folder
    }
    for (const entry of entries) {
      seen += 1;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const fullPath = path.join(dir, entry.name);
      const isFolder = entry.isDirectory();
      const canOpen = isFolder || (entry.isFile() && OPENABLE_TYPES.has(path.extname(entry.name).toLowerCase()));
      if (canOpen && words.every((word) => entry.name.toLowerCase().includes(word))) matches.push(fullPath);
      if (isFolder && depth < MAX_DEPTH) queue.push({ dir: fullPath, depth: depth + 1 });
    }
  }
  return matches;
}

async function openFile(name) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  const query = String(name || '').toLowerCase().trim();
  const words = query.split(/\s+/).filter(Boolean);
  if (!words.length) return { success: false, message: 'Say which file or folder to open.' };

  const userFolder = USER_FOLDERS.find((folder) => folder.toLowerCase() === query);
  const desktop = await getDesktopFolder();
  const folderPath = userFolder === 'Desktop' ? desktop : path.join(process.env.USERPROFILE || '', userFolder || '');
  let matches = userFolder ? [folderPath] : findFiles(words, desktop);
  const exact = matches.filter((file) => {
    const base = path.basename(file).toLowerCase();
    return base === query || path.parse(base).name === query;
  });
  if (exact.length) matches = exact;
  if (!matches.length) {
    return { success: false, message: `No file or folder named "${name}" in ${USER_FOLDERS.join(', ')}.` };
  }
  if (matches.length > 1) {
    return {
      success: false,
      message: `${matches.length} files match. Ask which one.`,
      choices: matches.slice(0, 5).map((file) => path.basename(file)),
    };
  }

  // Explorer opens it with the user's default app; its exit code says nothing about success
  const child = spawn('explorer.exe', [matches[0]], { stdio: 'ignore', detached: true });
  child.on('error', () => {});
  child.unref();
  await log('open_file', matches[0], true);
  return { success: true, opened: path.basename(matches[0]) };
}

// Only ever Windows temp junk. The error-safe loop skips every file in use, so nothing
// a running program needs is touched; freed space is measured as size before minus after.
const CLEAN_TEMP_SCRIPT = `
$targets = @($env:TEMP, (Join-Path $env:windir 'Temp')) | Where-Object { $_ } | Select-Object -Unique
$freed = 0.0; $deleted = 0; $skipped = 0
foreach ($t in $targets) {
  if (-not (Test-Path -LiteralPath $t)) { continue }
  foreach ($item in (Get-ChildItem -LiteralPath $t -Force -ErrorAction SilentlyContinue)) {
    try {
      $size = 0.0
      if ($item.PSIsContainer) {
        $size = [double]((Get-ChildItem -LiteralPath $item.FullName -Recurse -Force -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum)
      } else { $size = [double]$item.Length }
      Remove-Item -LiteralPath $item.FullName -Recurse -Force -ErrorAction Stop
      $freed += $size; $deleted++
    } catch { $skipped++ }
  }
}
$recycleMB = 0.0; $recycleCount = 0; $recycleLeft = 0; $recycleCleared = $false
if ($env:TANIYA_RECYCLE -eq 'true') {
  try {
    $bin = (New-Object -ComObject Shell.Application).Namespace(0xA)
    foreach ($i in @($bin.Items())) {
      try { $recycleMB += [double]$i.ExtendedProperty('System.Size') } catch {}
      $recycleCount++
    }
    if ($recycleCount -gt 0) {
      # Windows can report an error even when it worked, so the bin itself is counted again
      try { Clear-RecycleBin -Force -ErrorAction Stop } catch {}
      $recycleLeft = @($bin.Items()).Count
    }
    $recycleCleared = $recycleLeft -eq 0
  } catch { $recycleCleared = $false }
}
@{ freedMB = [math]::Round($freed / 1MB, 1); deleted = $deleted; skipped = $skipped; recycleMB = [math]::Round($recycleMB / 1MB, 1); recycleCount = $recycleCount; recycleLeft = $recycleLeft; recycleCleared = $recycleCleared } | ConvertTo-Json -Compress`;

async function cleanTemp({ recycleBin = false } = {}) {
  if (process.platform !== 'win32') return NOT_ON_PC;
  try {
    const { recycleMB, recycleCount, recycleLeft, recycleCleared, ...temp } = await runPowerShell(
      CLEAN_TEMP_SCRIPT,
      { TANIYA_RECYCLE: recycleBin ? 'true' : 'false' },
      120000
    );
    if (!recycleBin) {
      await log('clean_temp', `${temp.freedMB}MB`, true);
      return { success: true, ...temp };
    }
    await log('clean_temp', `${temp.freedMB}MB, bin ${recycleCleared ? `${recycleMB}MB` : 'not emptied'}`, recycleCleared);
    if (!recycleCleared) {
      return {
        success: false,
        message: 'The temp files were cleaned, but the Recycle Bin could not be fully emptied.',
        ...temp,
        recycleLeft,
      };
    }
    return { success: true, ...temp, recycleMB, recycleCount };
  } catch (error) {
    await log('clean_temp', 'failed', false);
    return { success: false, message: `Could not clean the temp files. ${error.message}` };
  }
}

module.exports = { openFile, closeWindow, controlVolume, controlBrightness, cleanTemp, runPowerShell };
