export function withChineseLocale(config) {
  const nl = config.includes('\r\n') ? '\r\n' : '\n';
  const setting = 'localeOverride = "zh-CN"';
  const header = /^[ \t]*\[desktop\][ \t]*(?:#.*)?$/m.exec(config);
  if (!header) return config + (config && !config.endsWith('\n') ? nl : '') + '[desktop]' + nl + setting + nl;
  const offset = header.index + header[0].length;
  const tail = config.slice(offset);
  const section = tail.split(/^[ \t]*\[/m,1)[0];
  const key = /^([ \t]*localeOverride[ \t]*=[ \t]*)(?:"[^"\r\n]*"|'[^'\r\n]*')/m;
  if (!key.test(section)) return config.slice(0,offset) + nl + setting + tail;
  return config.slice(0,offset) + section.replace(key,'$1"zh-CN"') + tail.slice(section.length);
}

// The profile and the network policy are independent. Keep the offline proxy
// confined to the non-persistent lab harness.
export function desktopSettings(persistent, config, source = process.env,
    systemLocale = Intl.DateTimeFormat().resolvedOptions().locale) {
  if (!persistent) {
    const proxy = 'http://127.0.0.1:1';
    return {env:{HTTP_PROXY:proxy, HTTPS_PROXY:proxy, NO_PROXY:'127.0.0.1,localhost'},
      flags:['--proxy-server='+proxy]};
  }

  const env = {};
  for (const key of ['HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','http_proxy','https_proxy','all_proxy']) {
    if (source[key]) env[key] = source[key];
  }
  for (const key of ['NO_PROXY','no_proxy']) {
    const existing = source[key] ?? source[key === 'NO_PROXY' ? 'no_proxy' : 'NO_PROXY'];
    env[key] = [...new Set([...(existing || '').split(',').filter(Boolean),'localhost','127.0.0.1','::1'])].join(',');
  }

  const section = config.split(/^\s*\[desktop\]\s*(?:#.*)?$/m)[1]?.split(/^\s*\[/m)[0] ?? '';
  const saved = section.match(/^\s*localeOverride\s*=\s*["']([a-zA-Z0-9_-]+)["']/m)?.[1];
  let locale;
  try {
    const raw = (saved || source.CODEXMM_LANG || systemLocale).replaceAll('_','-');
    const tag = new Intl.Locale(raw);
    locale = tag.language === 'zh' && tag.maximize().script === 'Hans' ? 'zh-CN' : tag.toString();
  } catch { /* Invalid hints fall back to the desktop's own language selection. */ }
  if (locale === 'zh-CN') Object.assign(env, {LANG:'zh_CN.UTF-8', LANGUAGE:'zh_CN:zh'});
  return {env, flags:locale ? ['--lang='+locale] : [], locale};
}

// The desktop resolves its translation setting during initialization. Only
// wait for connectivity, never send credentials or fetch feature assignments.
export async function waitForLocaleNetwork(settings, probe=localeProbe) {
  if (settings.locale !== 'zh-CN' || Object.keys(settings.env).some(k=>/^(http|https|all)_proxy$/i.test(k)))
    return 'skip';
  for (let attempt=0; attempt<3; attempt++) {
    if (await probe()) return 'ready';
    if (attempt<2) await new Promise(resolve=>setTimeout(resolve,350));
  }
  return 'offline';
}

async function localeProbe() {
  const {connect}=await import('node:tls');
  const host='ab.chatgpt.com';
  return new Promise(resolve=>{
    const socket=connect({host,servername:host,port:443});
    const finish=ok=>{clearTimeout(timer);socket.destroy();resolve(ok)};
    const timer=setTimeout(()=>finish(false),1600);
    socket.once('secureConnect',()=>finish(true));
    socket.once('error',()=>finish(false));
    socket.once('close',()=>{clearTimeout(timer);resolve(false)});
  });
}
