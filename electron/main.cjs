const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const QA_ROOT = 'D:/CodexBuilds/tasks';
const hidden = process.argv.includes('--start-hidden');

// 숨김 실행은 D:/CodexBuilds/tasks 하위의 실제 폴더 하나를 --user-data-dir=로 명시해야만 허용한다.
function readHiddenProfile() {
  try {
    const flags = process.argv.filter(arg => arg === '--user-data-dir' || arg.startsWith('--user-data-dir='));
    if (flags.length !== 1 || !flags[0].startsWith('--user-data-dir=')) return null;
    const requested = flags[0].slice('--user-data-dir='.length);
    if (!path.isAbsolute(requested)) return null;
    const resolved = path.resolve(requested);
    const real = fs.realpathSync.native(resolved);
    const rel = path.relative(QA_ROOT, real);
    const inside = rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
    if (path.relative(resolved, real) !== '' || !inside) return null;
    if (!fs.existsSync(real) || !fs.statSync(real).isDirectory()) return null;
    return real;
  } catch {
    return null;
  }
}

function startHidden() {
  const profile = readHiddenProfile();
  if (!profile) {
    app.quit();
    return;
  }
  try {
    app.setPath('userData', profile);
    app.commandLine.appendSwitch('mute-audio');
    app.whenReady().then(createHiddenWindow).catch(() => app.quit());
  } catch {
    app.quit();
  }
}

function createHiddenWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 1000,
    minWidth: 800,
    minHeight: 650,
    title: 'Pioneer',
    backgroundColor: '#172b34',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, offscreen: true, backgroundThrottling: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.setAudioMuted(true);
  return win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 1000,
    minWidth: 800,
    minHeight: 650,
    title: 'Pioneer',
    backgroundColor: '#172b34',
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

if (hidden) startHidden();
else app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('activate', () => {
  if (!hidden && BrowserWindow.getAllWindows().length === 0) createWindow();
});
