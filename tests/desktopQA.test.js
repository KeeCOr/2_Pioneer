import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { win32 as path } from 'node:path';
import { runInNewContext } from 'node:vm';

const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
const workspace = 'D:\\CodexBuilds\\tasks\\persona-p2p3-20261204\\02\\build\\Pioneer\\win-unpacked\\resources\\app.asar\\electron';
const approvedRoot = 'D:\\CodexBuilds\\tasks';
const profile = path.join(approvedRoot, 'enhancement-20261203', 'qa-guard', 'runs', '76543210fedcba9876543210fedcba98', 'profile');
const ordinary = {
  width: 1440, height: 1000, minWidth: 800, minHeight: 650,
  title: 'Pioneer', backgroundColor: '#172b34', autoHideMenuBar: true,
  webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
};

async function start(args = [], actualPaths = new Map(), fault = null) {
  const logs = [], windows = [], listeners = new Map();
  const realpath = value => actualPaths.get(path.resolve(value).toLowerCase()) ?? path.resolve(value);
  const mockFs = { realpathSync: Object.assign(realpath, { native: realpath }), existsSync: () => true,
    statSync: () => ({ isDirectory: () => true }) };
  let ready;
  class Window {
    constructor(options) {
      windows.push(JSON.parse(JSON.stringify(options)));
      logs.push(['window']);
      this.webContents = {
        setWindowOpenHandler() { logs.push(['new-window-handler']); },
        setAudioMuted(value) { logs.push(['audio-muted', value]); },
      };
    }
    loadFile(file) {
      logs.push(['load', file]);
      return fault === 'load' ? Promise.reject(new Error('load fault')) : Promise.resolve();
    }
    static getAllWindows() { return []; }
  }
  const app = {
    setPath(key, value) {
      logs.push(['profile', key, value]);
      if (fault === 'profile') throw new Error('profile fault');
    },
    commandLine: { appendSwitch: value => logs.push(['switch', value]) },
    quit: () => logs.push(['quit']),
    whenReady: () => ({
      then(fn) {
        ready = Promise.resolve().then(fn);
        return ready;
      },
    }),
    on: (event, listener) => listeners.set(event, listener),
  };
  const mockRequire = module => {
    if (module === 'electron') return { app, BrowserWindow: Window };
    if (['path', 'node:path'].includes(module)) return path;
    if (['fs', 'node:fs'].includes(module)) return mockFs;
    throw new Error('Unexpected module ' + module);
  };
  const execute = runInNewContext(`(function(require,__dirname,process,console){${main}\n})`);
  execute(mockRequire, workspace, { argv: ['electron', 'Pioneer.exe', ...args], platform: 'win32' }, { error() {}, warn() {} });
  await ready?.catch(() => {});
  await new Promise(resolve => setImmediate(resolve));
  return { logs, windows, activate: () => listeners.get('activate')() };
}

test('ordinary file launcher retains existing window and Electron isolation exactly', async () => {
  const { windows, logs } = await start();
  assert.deepEqual(windows, [ordinary]);
  assert.deepEqual(logs, [['window'], ['new-window-handler'], ['load', path.join(workspace, '..', 'dist', 'index.html')]]);
});

test('hidden activation cannot invoke the ordinary visible window path', async () => {
  const { windows, activate } = await start(['--start-hidden', `--user-data-dir=${profile}`]);
  activate();
  assert.equal(windows.length, 1);
  assert.equal(windows[0].show, false);
  const normal = await start();
  normal.activate();
  assert.deepEqual(normal.windows, [ordinary, ordinary]);
});

test('hidden profile initialization failure exits without scheduling a window', async () => {
  const { windows, logs } = await start(['--start-hidden', `--user-data-dir=${profile}`], new Map(), 'profile');
  assert.deepEqual(windows, []);
  assert.deepEqual(logs.map(row => row[0]), ['profile', 'quit']);
});

test('rejected hidden file load is caught and exits the hidden app', async () => {
  const { windows, logs } = await start(['--start-hidden', `--user-data-dir=${profile}`], new Map(), 'load');
  assert.equal(windows.length, 1);
  assert.equal(logs.at(-1)[0], 'quit');
});

test('explicit valid D-profile hidden launch sets profile and mute before own file page', async () => {
  const { windows, logs } = await start(['--start-hidden', `--user-data-dir=${profile}`]);
  assert.equal(windows.length, 1);
  const [options] = windows;
  assert.equal(options.show, false);
  assert.equal(options.webPreferences.offscreen, true);
  assert.equal(options.webPreferences.backgroundThrottling, false);
  for (const [key, value] of Object.entries(ordinary.webPreferences)) assert.equal(options.webPreferences[key], value, key);
  const profileIndex = logs.findIndex(row => row[0] === 'profile' && row[1] === 'userData' && row[2].toLowerCase() === profile.toLowerCase());
  const muteIndex = logs.findIndex(row => row[0] === 'audio-muted' && row[1] === true);
  const windowIndex = logs.findIndex(row => row[0] === 'window');
  const loadIndex = logs.findIndex(row => row[0] === 'load' && row[1] === path.join(workspace, '..', 'dist', 'index.html'));
  assert.ok(profileIndex >= 0 && profileIndex < windowIndex && windowIndex < muteIndex && muteIndex < loadIndex, JSON.stringify(logs));
});

test('hidden startup refuses absent, repeated, relative, foreign, and redirected profiles before any window', async () => {
  const bad = [
    [['--start-hidden'], new Map()],
    [['--start-hidden', '--user-data-dir=relative'], new Map()],
    [['--start-hidden', '--user-data-dir=C:\\Users\\Tester\\AppData'], new Map()],
    [['--start-hidden', `--user-data-dir=${profile}`, `--user-data-dir=${profile}`], new Map()],
    [['--start-hidden', `--user-data-dir=${profile}`], new Map([[profile.toLowerCase(), 'C:\\Users\\Tester\\AppData']])],
  ];
  for (const [args, paths] of bad) {
    const { windows, logs } = await start(args, paths);
    assert.deepEqual(windows, []);
    assert.ok(logs.some(row => row[0] === 'quit'));
    assert.ok(!logs.some(row => row[0] === 'profile' || row[0] === 'load'));
  }
});
