import {access, stat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {homedir} from 'node:os';
import {delimiter, isAbsolute, join} from 'node:path';

export const windows = process.platform === 'win32';
export const mac = process.platform === 'darwin';
export const state = windows ? import.meta.dirname : join(homedir(), mac ? 'Library/Application Support/CodexMM' : '.local/share/codexmm');
export const envFile = join(state, '.env');
export const profile = join(state, '.picker-profile');

async function executable(paths) {
  for (const path of paths) {
    if (!path || !isAbsolute(path)) continue;
    try {
      await access(path, constants.X_OK);
      if ((await stat(path)).isFile()) return path;
    } catch { /* try the next installation */ }
  }
}

function onPath(name) {
  return (process.env.PATH ?? '').split(delimiter).filter(isAbsolute).map(dir => join(dir, name));
}

export async function agentPath(setting) {
  if (setting) return setting;
  if (windows) return join(homedir(), '.gemini', 'bin', 'agy.exe');
  return await executable([join(homedir(), '.local/bin/agy'), ...onPath('agy'),
    '/opt/homebrew/bin/agy', '/usr/local/bin/agy']) ?? join(homedir(), '.gemini/bin/agy');
}

export async function unixDesktop(setting) {
  const paths = setting ? [setting] : mac
    ? ['Codex','ChatGPT'].flatMap(name => ['/Applications', join(homedir(),'Applications')].map(dir =>
      join(dir, name+'.app', 'Contents/MacOS', name)))
    : ['/usr/bin/chatgpt','/opt/ChatGPT/chatgpt',...onPath('chatgpt')];
  const path = await executable(paths);
  if (!path) throw Error('Install the official desktop app or set CODEXMM_DESKTOP in .env. / 请安装官方桌面版或在 .env 中指定 CODEXMM_DESKTOP。');
  return path;
}

export function unixSession() {
  const env = {};
  for (const key of ['DISPLAY','WAYLAND_DISPLAY','XDG_RUNTIME_DIR','XDG_SESSION_TYPE',
    'DBUS_SESSION_BUS_ADDRESS','XDG_CURRENT_DESKTOP','XAUTHORITY','LANG','LC_ALL','USER','LOGNAME','SHELL','TMPDIR']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}
