import {execFile, spawn} from 'node:child_process';
import {constants} from 'node:fs';
import {access, copyFile, readFile, stat} from 'node:fs/promises';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseEnv, promisify} from 'node:util';
import {configuredProviders, loadProviders, discoverModels} from './real-responses.mjs';
import {loadAgentProviders} from './agent-providers.mjs';
import {homedir} from 'node:os';

const directory = import.meta.dirname;
const profile = join(directory, '.picker-profile');
const envFile = join(directory, '.env');
const exec = promisify(execFile);
const language = process.env.CODEXMM_LANG ?? Intl.DateTimeFormat().resolvedOptions().locale;
const localized = (en, zh) => /^zh\b/i.test(language) ? zh : en;

async function findDesktop() {
  const powershell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const command = `
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding
    $package = Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1
    if ($package) { Join-Path $package.InstallLocation 'app\\ChatGPT.exe' }
  `;
  const {stdout} = await exec(powershell, ['-NoProfile', '-NonInteractive', '-Command', command], {
    windowsHide:true, timeout:10000,
  });
  const desktop = stdout.trim();
  if (!desktop) throw Error(localized('Install the official Codex desktop app for this Windows user, then start CodexMM again.', '请先为当前 Windows 用户安装官方 Codex 桌面版，再重新启动。'));
  await access(desktop);
  return desktop;
}

async function pickerHealth(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/v1/picker-health`, {
      redirect:'error', signal:AbortSignal.timeout(1500),
    });
    if (response.ok) return await response.json();
  } catch { /* The local gateway may be closed. */ }
}

function isOurProfile(health) {
  return typeof health?.profile === 'string' && health.profile.toLowerCase() === profile.toLowerCase();
}

async function savedPort() {
  try {
    const config = await readFile(join(profile, 'codex', 'config.toml'), 'utf8');
    const port = Number(config.match(/^base_url = "http:\/\/127\.0\.0\.1:(\d+)\/v1"$/m)?.[1]);
    return port >= 1 && port <= 65535 ? port : undefined;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

async function portAvailable(port) {
  const probe = createServer();
  probe.listen(port, '127.0.0.1');
  try {
    await once(probe, 'listening');
  } catch (error) {
    if (error.code === 'EADDRINUSE' || error.code === 'EACCES') return false;
    throw error;
  }
  probe.close();
  await once(probe, 'close');
  return true;
}

async function prepareCursorSdk(candidate) {
  const settings = candidate ?? parseEnv((await readFile(envFile, 'utf8')).replace(/^\uFEFF/, ''));
  if (!(settings.CURSOR_API_KEY || process.env.CURSOR_API_KEY)?.trim()) return;

  const npmCli = join(directory, 'runtime', 'node_modules', 'npm', 'bin', 'npm-cli.js');
  try {
    await access(npmCli);
    await access(join(directory, 'package-lock.json'));
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }

  try {
    await access(join(directory, 'node_modules', '@cursor', 'sdk', 'package.json'));
    await access(join(directory, 'node_modules', '@cursor', 'sdk-win32-x64', 'package.json'));
    return;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  console.log(localized('Installing the Cursor SDK from npm on first use.', '首次使用 Cursor，正在从 npm 安装配套 SDK。'));
  try {
    await exec(process.execPath, [npmCli, 'ci', '--ignore-scripts', '--no-audit', '--no-fund',
      '--registry=https://registry.npmjs.org', '--cache', join(directory, '.npm-cache')], {
      cwd:directory, windowsHide:true, timeout:120000,
    });
  } catch {
    console.warn(localized('The Cursor SDK could not be installed. Check your npm connection and restart to retry.', 'Cursor SDK 安装失败，请检查 npm 网络连接。下次启动时会重试。'));
  }
}

async function checkProviders(indices) {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const candidate = parseEnv(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
  const api = await loadProviders(true,candidate);
  await Promise.all(indices.map(async index => {
    const name = ['DEEPSEEK','ARK','Cursor','Antigravity'][index];
    let count = 0, reason = 'connection';
    try {
      if (index < 2) {
        const provider = api.find(p => p.prefix === name);
        if (!provider) reason = 'settings';
        else count = (await discoverModels(provider)).length;
      } else {
        if (index === 2) await prepareCursorSdk(candidate);
        count = (await loadAgentProviders(profile,name,candidate)).length;
        reason = index === 2 ? 'cursor' : 'cli';
      }
    } catch (error) {
      const message = String(error.message);
      reason = /^HTTP (\d{3})$/.exec(message)?.[1] ??
        (/activation lookup|activation list/.test(message) ? 'activation' :
         /no compatible/.test(message) ? 'empty' : 'connection');
    }
    console.log('CHECK ' + index + ' ' + count + ' ' + (count ? 'ok' : reason));
  }));
}

async function run(command, args) {
  const child = spawn(command, args, {stdio:'inherit', windowsHide:true});
  const [code] = await once(child, 'exit');
  process.exitCode = code ?? 1;
}

async function start() {
  try {
    await copyFile(join(directory, '.env.example'), envFile, constants.COPYFILE_EXCL);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  const explicitPort = process.env.CODEX_PICKER_PORT;
  let port = Number(explicitPort ?? await savedPort() ?? '50529');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw Error(localized('CODEX_PICKER_PORT must be an integer from 1 to 65535.', 'CODEX_PICKER_PORT 必须是 1 到 65535 的整数。'));
  }
  const flags = ['--workspace-profile', '--chat', '--vision', '--allow-other-images', '--new-chat'];
  const health = await pickerHealth(port);
  if (isOurProfile(health)) {
    const catalog = await stat(join(profile,'codex','models.json'));
    if ((await stat(envFile)).mtimeMs > catalog.mtimeMs) {
      throw Error(localized('Settings saved. Fully quit the running CodexMM instance, then reopen it to refresh the model list.',
        '配置已保存。请完全退出正在运行的 CodexMM，再重新打开以刷新模型列表。'));
    }
    flags.push('--attach');
  }
  else {
    const settings = parseEnv((await readFile(envFile,'utf8')).replace(/^\uFEFF/,''));
    const cli = settings.ANTIGRAVITY_CLI || process.env.ANTIGRAVITY_CLI || join(homedir(),'.gemini','bin','agy.exe');
    if (!configuredProviders(settings).length && !(settings.CURSOR_API_KEY || process.env.CURSOR_API_KEY)?.trim()
        && !process.env.CURSOR_KEY_FILE && !settings.CURSOR_KEY_FILE &&
        !await access(cli).then(()=>true,()=>false) &&
        !await access(join(profile,'agent-providers.env')).then(()=>true,()=>false)) {
      console.error(localized('Configure one provider in .env to begin.', '请在 .env 中配置任意一家模型服务。'));
      process.exitCode = 42;
      return;
    }
    if (health || !(await portAvailable(port))) {
      if (explicitPort) throw Error(localized(`Local port ${port} is unavailable. Change CODEX_PICKER_PORT and retry.`, `本地端口 ${port} 已被占用或不可用，请更换 CODEX_PICKER_PORT 后重试。`));
      console.log(localized(`Local port ${port} is unavailable. Selecting a free port.`, `本地端口 ${port} 不可用，将自动选择空闲端口。`));
      port = 0;
    }
    if (!explicitPort) flags.push('--auto-port');
  }
  const desktop = await findDesktop();
  if (!flags.includes('--attach')) await prepareCursorSdk();
  flags.push(`--port=${port}`);
  const entry = fileURLToPath(new URL('./desktop-live.mjs', import.meta.url));
  await run(process.execPath, [entry, desktop, ...flags]);
}

try {
  if (process.platform !== 'win32' || Number(process.versions.node.split('.')[0]) < 24) {
    throw Error(localized('CodexMM requires Windows and Node.js 24 or newer.', 'CodexMM 需要 Windows 和 Node.js 24 或更高版本。'));
  }
  const args = process.argv.slice(2);
  if (args.length === 0) await start();
  else if (args.length === 2 && args[0] === '--check' && /^[0-3](,[0-3]){0,3}$/.test(args[1]))
    await checkProviders([...new Set(args[1].split(',').map(Number))]);
  else throw Error(localized('Use the CodexMM shortcut or run Start-CodexMM.cmd.', '请从 CodexMM 快捷方式启动，或运行 Start-CodexMM.cmd。'));
} catch (error) {
  const missingFile = localized('A required file is missing. Check the installation and start CodexMM again.', '缺少启动文件，请检查安装目录后重试。');
  console.error(error.code === 'ENOENT' ? missingFile : error.message);
  process.exitCode = 1;
}
