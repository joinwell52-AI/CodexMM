// The desktop SDK couples its configuration store to analytics.
export function withConfigCache(config, choice) {
  if (choice !== '1' && choice !== '0') return config;
  const nl=config.includes('\r\n')?'\r\n':'\n';
  const value=choice==='1'?'true':'false';
  const setting='enabled = '+value;
  const header=/^[ \t]*\[analytics\][ \t]*(?:#.*)?$/m.exec(config);
  if (!header) {
    if (/^[ \t]*analytics[ \t]*[.=]/m.test(config)) throw Error('Unsupported inline analytics configuration');
    return config+(config && !config.endsWith('\n')?nl:'')+'[analytics]'+nl+setting+nl;
  }
  const offset=header.index+header[0].length;
  const tail=config.slice(offset);
  const section=tail.split(/^[ \t]*\[/m,1)[0];
  const key=/^([ \t]*enabled[ \t]*=[ \t]*)(?:true|false)(?=[ \t]*(?:#.*)?$)/m;
  if (!key.test(section)) return config.slice(0,offset)+nl+setting+tail;
  return config.slice(0,offset)+section.replace(key,'$1'+value)+tail.slice(section.length);
}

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
