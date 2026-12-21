import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {pathToFileURL} from 'node:url';
import {listActivatedArkModels} from './ark-activations.mjs';
import {envFile} from './platform.mjs';
import {createHash} from 'node:crypto';
import {request as httpRequest} from 'node:http';
import {Readable} from 'node:stream';
import {customGroups,customRequest,discoverCustom} from './custom-provider.mjs';

const specifications = [
  {provider:'DeepSeek', prefix:'DEEPSEEK', host:'api.deepseek.com', basePath:'', alias:'lab-real/deepseek'},
  {provider:'豆包', prefix:'ARK', host:'ark.cn-beijing.volces.com', basePath:'/api/v3', alias:'lab-real/doubao'},
  {provider:'千问',prefix:'QWEN',host:'dashscope.aliyuncs.com',basePath:'/compatible-mode/v1',alias:'lab-real/qwen'},
];

async function readProviderSettings() {
  const source = await readFile(envFile, 'utf8');
  const entries = source.replace(/^\uFEFF/, '').split(/\r?\n/).filter(line =>
    /^\s*(?:export\s+)?(?:(?:DEEPSEEK|ARK|QWEN|LMSTUDIO|CUSTOM(?:_\d+)?)_(?:API_KEY|BASE_URL|MODEL_ID)|(?:ARK_)?(?:ACCESS_KEY_ID|SECRET_ACCESS_KEY))\s*=/.test(line));
  return parseEnv(entries.join('\n'));
}

function arkAccessKeys(values) {
  const explicit = Boolean(values.ARK_ACCESS_KEY_ID || values.ARK_SECRET_ACCESS_KEY);
  return {
    accessKeyId:explicit ? values.ARK_ACCESS_KEY_ID : values.ACCESS_KEY_ID,
    secretKey:explicit ? values.ARK_SECRET_ACCESS_KEY : values.SECRET_ACCESS_KEY,
  };
}

export function configuredProviders(values) {
  const {accessKeyId, secretKey} = arkAccessKeys(values);
  return specifications.filter(spec => spec.prefix !== 'ARK' ? values[spec.prefix+'_API_KEY']?.trim()
    : values.ARK_API_KEY?.trim() && accessKeyId?.trim() && secretKey?.trim());
}

export async function loadProviders(desktop = false, candidate) {
  const values = {...parseEnv(await readFile(new URL('./.env.example',import.meta.url),'utf8')), ...(candidate ?? await readProviderSettings())};
  if (desktop && [values.ARK_API_KEY,values.ARK_ACCESS_KEY_ID,values.ARK_SECRET_ACCESS_KEY].some(v=>v?.trim()) &&
      !configuredProviders(values).some(p=>p.prefix==='ARK')) console.warn('ARK configuration incomplete');
  return (desktop ? configuredProviders(values) : specifications.filter(s=>s.prefix!=='QWEN')).flatMap(spec => {
    try {
    const apiKey = values[`${spec.prefix}_API_KEY`];
    const model = values[`${spec.prefix}_MODEL_ID`];
    const base = values[`${spec.prefix}_BASE_URL`];
    if (!apiKey || !model || !base) throw Error(`${spec.provider} missing test settings`);
    const url = new URL(base);
    const basePath = url.pathname.replace(/\/+$/, '');
    if (url.origin !== `https://${spec.host}` || basePath !== spec.basePath ||
        url.username || url.password || url.search || url.hash) {
      throw Error(`${spec.provider} endpoint differs from its verified official URL`);
    }
    url.pathname = `${basePath}/responses`;
    if (spec.prefix !== 'ARK') return {...spec, model, url, apiKey};
    return {...spec, model, url, apiKey, ...arkAccessKeys(values)};
    } catch (error) {
      if (!desktop) throw error;
      console.warn(spec.prefix + ' configuration invalid. Check the official endpoint and model ID.');
      return [];
    }
  });
}

export async function loadDesktopProviders() {
  const [deepseek,ark] = await loadProviders();
  const configured = JSON.parse(await readFile(new URL('./ark-picker-models.json',import.meta.url),'utf8'));
  if (!Array.isArray(configured)) throw Error('Invalid Doubao picker list');
  const seen = new Set();
  for (const entry of configured) {
    if (!/^doubao-[a-z0-9-]+$/.test(entry.model) || !entry.label?.trim() || seen.has(entry.model)) {
      throw Error('Each Doubao picker entry requires a unique model ID and display name');
    }
    seen.add(entry.model);
  }
  const defaultEntry = configured.find(entry => entry.model === ark.model);
  const listed = configured.filter(entry => entry.model !== ark.model).map(entry => ({
    ...ark, model:entry.model, label:entry.label, image:entry.image === true, alias:`lab-real/${entry.model}`,
  }));
  return [deepseek,{...ark,label:defaultEntry?.label ?? `豆包 (${ark.model})`,image:defaultEntry?.image === true},...listed];
}

export function qwenCatalog(provider,data) {
  // The catalog also lists speech, embeddings, dated snapshots and realtime endpoints.
  const family = /^qwen(?:3\.[5-9]|[4-9](?:\.\d+)?)-(?:flash|plus|max|\d+(?:\.\d+)?[bt](?:-a\d+b)?)$/;
  const ids = [...new Set(data.map(x=>x?.id).filter(id=>typeof id==='string' && family.test(id)))];
  if (!ids.length) throw Error('no compatible chat models in the API list');
  return ids.sort((a,b)=>Number(b===provider.model)-Number(a===provider.model))
    .map(model=>({...provider,model,label:'Qwen · '+model,alias:'lab-real/'+model,image:true}));
}

export async function discoverModels(provider) {
  const url = new URL(provider.url);
  url.pathname = url.pathname.replace(/\/responses$/, '/models');
  const response = await fetch(url, {
    headers:{Authorization:`Bearer ${provider.apiKey}`}, redirect:'error', signal:AbortSignal.timeout(12000),
  });
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  const {data} = await response.json();
  if (!Array.isArray(data)) throw Error('invalid model list');
  if (provider.prefix==='QWEN') return qwenCatalog(provider,data);

  const isDeepSeek = provider.prefix === 'DEEPSEEK';
  const idPattern = isDeepSeek ? /^deepseek-[a-z0-9.-]+$/ : /^doubao-[a-z0-9.-]+$/;
  const eligible = data.filter(item => {
    if (typeof item?.id !== 'string' || !idPattern.test(item.id)) return false;
    const input = isDeepSeek ? item.input_modalities : item.modalities?.input_modalities;
    const output = isDeepSeek ? item.output_modalities : item.modalities?.output_modalities;
    return (isDeepSeek || (item.status === 'Published' && item.api_supported?.responses === true)) &&
      Array.isArray(input) && input.includes('text') && Array.isArray(output) && output.includes('text');
  });
  const activated = isDeepSeek ? null : await listActivatedArkModels(provider.accessKeyId, provider.secretKey,
    eligible.map(item => item.name).filter(name => typeof name === 'string' && idPattern.test(name)));
  const latest = new Map();
  for (const item of eligible) {
    if (activated && !activated.has(item.name)) continue;
    const family = isDeepSeek ? item.id : item.name;
    const saved = latest.get(family);
    if (!saved || item.id === provider.model || (saved.id !== provider.model && item.created > saved.created)) {
      latest.set(family, item);
    }
  }
  const models = [...latest.values()].sort((a,b) => Number(b.id === provider.model) - Number(a.id === provider.model)).map(item => {
    const displayName = isDeepSeek ? item.name : activated.get(item.name);
    return {...provider, model:item.id,
      label:typeof displayName === 'string' && /^[\p{L}\p{N}._ -]{1,100}$/u.test(displayName) ? displayName : item.id,
      alias:item.id === provider.model ? provider.alias : `lab-real/${item.id}`,
      image:(isDeepSeek ? item.input_modalities : item.modalities.input_modalities).includes('image'),
    };
  });
  if (models.length === 0) throw Error('no compatible chat models in the API list');
  return models;
}

export async function discoverLMStudio(values, request = fetch) {
  const address = values.LMSTUDIO_BASE_URL?.trim();
  if (!address) return [];
  const base = new URL(address);
  if (base.protocol !== 'http:' || !['127.0.0.1','localhost','[::1]'].includes(base.hostname) ||
      base.username || base.password || base.search || base.hash || !/^\/(v1\/?)?$/.test(base.pathname))
    throw Error('Expected loopback LM Studio URL');
  const apiKey = values.LMSTUDIO_API_KEY?.trim();
  const response = await request(new URL('/api/v1/models',base), {
    redirect:'error', signal:AbortSignal.timeout(4000), headers:apiKey ? {Authorization:'Bearer '+apiKey} : {},
  });
  if (!response.ok) throw Error('HTTP '+response.status);
  const {models} = await response.json();
  const routes = [];
  for (const entry of models) {
    if (entry.type !== 'llm') continue;
    for (const instance of entry.loaded_instances ?? []) {
      const model = instance.id;
      if (typeof model !== 'string' || !model.trim() || /[\x00-\x1f]/.test(model) || routes.some(p=>p.model===model)) continue;
      routes.push({provider:'LM Studio',prefix:'LMSTUDIO',model,apiKey,
        label:'LM Studio · '+model,alias:'lab-real/lmstudio-'+createHash('sha256').update(model).digest('hex').slice(0,20),
        url:new URL('/v1/responses',base),image:entry.capabilities?.vision===true,
        context:instance.config?.context_length});
    }
  }
  return routes;
}

export function localModes(route) {
  const zh = /^zh/i.test(process.env.CODEXMM_LANG || Intl.DateTimeFormat().resolvedOptions().locale);
  const label = 'LM Studio · ';
  return [
    {...route,plainChat:true,label:label+(zh?'纯聊天':'Chat only')+' · '+route.model},
    {...route,alias:route.alias+'-tools',label:label+(zh?'工具':'Tools')+' · '+route.model},
  ];
}

export async function discoverDesktopProviders() {
  const providers = await loadProviders(true);
  const results = await Promise.allSettled(providers.map(discoverModels));
  const models = [];
  for (const [index, result] of results.entries()) {
    const {prefix} = providers[index];
    if (result.status === 'fulfilled') {
      models.push(...result.value);
      console.log(`${prefix} model catalog refreshed (${result.value.length} models).`);
    } else {
      const cause = result.reason?.message;
      const detail = /^(?:HTTP \d{3}|invalid model list|no compatible chat models in the API list|missing Ark Access Key ID or Secret Access Key|activation lookup HTTP \d{3}|activation lookup: [\w.-]+|activation lookup rejected|(?:invalid|incomplete) activation list)$/.test(cause ?? '') ? cause : 'request failed';
      console.warn(`${prefix} model catalog unavailable (${detail}).`);
    }
  }
  const local = await readProviderSettings();
  for (const group of customGroups(local)) {
    try {
      const routes=await discoverCustom(local,group);
      models.push(...routes);
      console.log(group+' verified models: '+routes.length+', tools: '+routes.filter(p=>!p.plainChat).length);
    } catch (error) {
      const reason=/^(HTTP \d{3}|settings)$/.test(error.message)?error.message:'check URL, key and model ID';
      console.warn(group+' model catalog unavailable ('+reason+').');
    }
  }
  if (local.LMSTUDIO_BASE_URL) {
    try {
      const routes = await discoverLMStudio(local);
      models.push(...routes.flatMap(localModes));
      if (routes.length) console.log('LM Studio model catalog refreshed ('+routes.length+' loaded models).');
      else console.warn('LM Studio model catalog unavailable (no compatible loaded models).');
    } catch (error) {
      if ((error.cause?.code ?? error.code)==='ECONNREFUSED' && models.length) {
        console.log('LM Studio local server refused connection. Skipping optional provider.');
      } else console.warn('LM Studio model catalog unavailable. Check Server Settings, URL and token.',
        /^HTTP \d{3}$/.test(error.message) ? error.message : '');
    }
  }
  return models;
}

export function reasoningCatalog(provider) {
  const deep = provider.prefix === 'DEEPSEEK';
  const levels = deep ? ['low','high','xhigh'] : provider.prefix === 'ARK' ? ['low','medium','high','xhigh'] : [];
  return {
    default_reasoning_level:levels.at(-1) ?? null,
    supported_reasoning_levels:levels.map(effort => ({effort,description:effort === 'xhigh' ? 'Maximum reasoning' : effort + ' reasoning'})),
  };
}

export function chatOptions(provider, body) {
  const catalog = reasoningCatalog(provider);
  const requested = body.reasoning?.effort;
  const effort = catalog.supported_reasoning_levels.some(level => level.effort === requested)
    ? requested : catalog.default_reasoning_level;
  const reasoning = {effort:effort === 'xhigh' ? 'max' : effort};
  if (provider.prefix === 'DEEPSEEK') return {reasoning};
  if (provider.prefix === 'ARK') return {thinking:{type:'enabled'}, reasoning};
  return provider.thinking ?? {};
}

export function upstreamRequest(provider, input, maxOutputTokens, options = {}, signal) {
  if (provider.plainChat) options = {};
  if (provider.prefix==='CUSTOM') return customRequest(provider,{
    model:provider.model,input,stream:true,store:false,max_output_tokens:maxOutputTokens,...options,
  },signal);
  const init = {
    method:'POST', redirect:'error', signal,
    headers:{...(provider.apiKey ? {Authorization:`Bearer ${provider.apiKey}`} : {}), 'Content-Type':'application/json', Accept:'text/event-stream'},
    body:JSON.stringify({model:provider.model, input, stream:true, store:false, max_output_tokens:maxOutputTokens,
      ...options}),
  };
  if (provider.prefix !== 'LMSTUDIO') return fetch(provider.url, init);
  // Local prefill can exceed fetch's five-minute idle timeout. Keep cancellation
  // tied to the originating Codex request, and never follow redirects.
  return new Promise((resolve,reject)=>{
    const req = httpRequest(provider.url, {
      method:'POST',signal,agent:false,
      headers:{...init.headers,'Content-Length':Buffer.byteLength(init.body)},
    }, res=>{
      if (res.statusCode>=300 && res.statusCode<400 || res.statusCode===204 || res.statusCode===205) {
        res.resume();
        reject(Error('Unexpected LM Studio response '+res.statusCode));
        return;
      }
      resolve(new Response(Readable.toWeb(res),{status:res.statusCode,headers:res.headers}));
    });
    req.on('error',reject);
    req.end(init.body);
  });
}

function safeId(value) {
  return typeof value === 'string' && /^[a-z0-9_.:-]{1,160}$/i.test(value) ? value : undefined;
}

export async function summarize(response) {
  const payload = await response.text();
  const requestId = safeId(response.headers.get('x-request-id') ?? response.headers.get('x-tt-logid'));
  const result = {httpStatus:response.status, requestId};
  if (!response.ok) {
    try {
      const data = JSON.parse(payload);
      result.errorCode = safeId(String(data.error?.code ?? data.code ?? 'unknown'));
      result.errorType = safeId(data.error?.type);
    } catch { result.errorCode = 'non-json-error'; }
    return {result, payload};
  }
  const events = payload.split(/\r?\n/).filter(line => line.startsWith('data:')).flatMap(line => {
    try { return [JSON.parse(line.slice(5))]; } catch { return []; }
  });
  const terminal = events.findLast(event => ['response.completed','response.incomplete','response.failed','error'].includes(event.type));
  const value = terminal?.response;
  const output = value?.output?.flatMap(item => item.content ?? [])
    .filter(content => content.type === 'output_text').map(content => content.text).join('') ||
    events.filter(event => event.type === 'response.output_text.delta').map(event => event.delta).join('');
  Object.assign(result, {
    responseId:safeId(value?.id), actualModel:safeId(value?.model), terminalEvent:terminal?.type,
    responseStatus:value?.status, output:output.trim(),
    usage:Object.fromEntries(['input_tokens','output_tokens','total_tokens'].filter(key =>
      Number.isInteger(value?.usage?.[key])).map(key => [key, value.usage[key]])),
  });
  return {result, payload};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const providers = await loadProviders();
    const greeting = process.argv.includes('--greeting');
    const results = await Promise.all(providers.map(async provider => {
      const target = {provider:provider.provider, endpoint:provider.url.href, requestedModel:provider.model};
      const start = performance.now();
      try {
        const ack = `ACK-${provider.prefix}`;
        const prompt = greeting ? '你好，在吗？请用一句简短的中文回答。' : `Reply with exactly ${ack} and nothing else.`;
        const upstream = await upstreamRequest(provider, prompt, 64);
        const {result} = await summarize(upstream);
        return {...target, ...result, durationMs:Math.round(performance.now()-start),
          pass:result.httpStatus === 200 && result.terminalEvent === 'response.completed' &&
            Boolean(result.actualModel) && (greeting ? /\p{Script=Han}/u.test(result.output) : result.output === ack)};
      } catch (error) {
        return {...target, pass:false, failure:safeId(error.cause?.code) ?? error.name};
      }
    }));
    console.log(JSON.stringify({scope:'Direct live provider Responses API over HTTPS; synthetic test prompts only',
      test:greeting?'short Mandarin greeting':'exact acknowledgement',results}, null, 2));
    if (results.some(result => !result.pass)) process.exitCode = 1;
  } catch (error) {
    console.error('Live test setup failed:', error instanceof TypeError ? 'invalid configuration' : error.message);
    process.exitCode = 1;
  }
}
