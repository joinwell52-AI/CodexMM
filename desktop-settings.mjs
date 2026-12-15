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
  return {env, flags:locale ? ['--lang='+locale] : [], locale};
}
