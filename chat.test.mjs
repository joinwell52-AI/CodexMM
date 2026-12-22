import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {handoffStore} from './handoff.mjs';
import {relayCodexStream,withHandoff} from './codex-responses.mjs';
import {agentPrompt} from './agent-providers.mjs';
import {desktopSettings,withChineseLocale,withConfigCache} from './desktop-settings.mjs';
import {discoverCustom,customGroups} from './custom-provider.mjs';

const sample={CUSTOM_BASE_URL:'https://models.example/v1',CUSTOM_API_KEY:'demo',CUSTOM_MODEL_ID:'lab/chat'};
function probeDir(t) {
  const dir=mkdtempSync(join(tmpdir(),'codexmm-probe-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('custom chat verifies a tool round trip, caches success and rechecks changed credentials',async t=>{
  const dir=probeDir(t);
  const paths=[];
  const request=async(url,options)=>{
    paths.push(url.pathname);
    assert.equal(options.redirect,'error');
    if (options.headers.Authorization!=='Bearer demo') return new Response('',{status:401});
    if (url.pathname==='/v1/responses') return new Response('',{status:404});
    const {messages,tools}=JSON.parse(options.body);
    const last=messages.at(-1);
    let message={content:last.content.split(' ').at(-1)};
    if (tools && last.role==='user') message={tool_calls:[{id:'abc',function:{name:'read_test_code',arguments:'{}'}}]};
    if (last.role==='tool') {
      assert.equal(last.tool_call_id,'abc');
      assert.equal(messages.at(-2).tool_calls[0].function.name,'read_test_code');
    }
    return Response.json({choices:[{message}]});
  };
  const verify=values=>discoverCustom(values,'CUSTOM',{dir,request});
  const [model]=await verify(sample);
  assert.equal(model.plainChat,false);
  assert.equal(model.url.pathname,'/v1/chat/completions');
  assert.deepEqual(paths,['/v1/responses',...Array(3).fill('/v1/chat/completions')]);
  assert.equal((await verify(sample))[0].alias,model.alias);
  assert.equal(paths.length,4);
  assert.ok(!readFileSync(join(dir,readdirSync(dir)[0]),'utf8').includes('demo'));
  await assert.rejects(verify({...sample,CUSTOM_API_KEY:'bad'}),/401/);
  assert.equal(paths.length,5);
});

test('custom endpoints reject remote HTTP, URL credentials, invalid replies and failed models',async t=>{
  const dir=probeDir(t);
  const request=async()=>new Response('not a response');
  for(const url of ['http://models.example','https://user:key@example.com','https://example.com/?token=1']) {
    await assert.rejects(discoverCustom({...sample,CUSTOM_BASE_URL:url},'CUSTOM',{dir,request}),/settings/);
  }
  await assert.rejects(discoverCustom({...sample,CUSTOM_BASE_URL:'http://127.0.0.1:8111/v1/responses'},'CUSTOM',{dir,request}),/invalid stream/);
  assert.deepEqual(readdirSync(dir),[]);
  assert.deepEqual(customGroups({...sample,CUSTOM_2_BASE_URL:'https://second.example'}),['CUSTOM','CUSTOM_2']);
});

test('verified text-only Responses models stay usable without tools and unverified models are excluded',async t=>{
  const dir=probeDir(t);
  const request=async(url,init)=>{
    const b=JSON.parse(init.body);
    if (b.model==='missing') return new Response('',{status:403});
    if (b.tools) return new Response('',{status:400});
    const item={role:'assistant',content:[{text:b.input[0].content[0].text.split(' ').at(-1)}]};
    return new Response('data:'+JSON.stringify({type:'response.output_item.done',item})+'\n\ndata:{"type":"response.completed"}\n\n');
  };
  const values={...sample,CUSTOM_MODEL_ID:'a,b,missing,a'};
  const list=await discoverCustom(values,'CUSTOM',{dir,request});
  assert.deepEqual(list.map(m=>m.model),['a','b']);
  assert.ok(list.every(m=>m.plainChat));
  await assert.rejects(discoverCustom(values,'CUSTOM',{dir,request,force:true}),/403/);
});
test('configuration cache preserves unrelated preferences and supports opt-out',()=>{
  for (const nl of ['\n','\r\n']) {
    const original=['[feedback]','enabled = false','[analytics] # setting','enabled = false # usage','[other]','enabled = false'].join(nl);
    const on=withConfigCache(original,'1');
    assert.equal(on,original.replace('false # usage','true # usage'));
    assert.equal(withConfigCache(on,'0'),original);
    assert.equal(withConfigCache(original,undefined),original);
    for(const text of ['',original,'[desktop]'+nl+'[analytics]'+nl+'[other]']) {
      const enabled=withConfigCache(text,'1');
      assert.equal(withConfigCache(enabled,'1'),enabled);
      assert.match(enabled,/\[analytics\].*\r?\nenabled = true/);
    }
  }
});
test('Load Chinese persists only the desktop language and survives subsequent launches',()=>{
  for(const nl of ['\n','\r\n']) {
    const before = ['[desktop] # UI',"localeOverride = 'en-US' # preference",'[other]','localeOverride = "en"'].join(nl);
    const after = withChineseLocale(before);
    assert.equal(after,before.replace("'en-US'",'"zh-CN"'));
    for(const config of ['',after,'[desktop]'+nl+'[other]'+nl+'localeOverride = "en"','[windows]']) {
      const saved = withChineseLocale(config);
      assert.equal(withChineseLocale(saved),saved);
      assert.deepEqual(desktopSettings(true,saved,{},'en-US').flags,['--lang=zh-CN']);
    }
  }
});
import {discoverLMStudio,localModes} from './real-responses.mjs';
import {createServer as createLocalTestServer} from 'node:http';

test('local token authenticates discovery and inference without sending tools or instructions',async()=>{
  const seen=[];
  const server=createLocalTestServer(async(req,res)=>{
    let body='';
    for await (const part of req) body+=part;
    seen.push([req.url,req.headers.authorization,body && JSON.parse(body)]);
    if (req.headers.authorization!=='Bearer token-test') return res.writeHead(401).end();
    res.end(JSON.stringify({models:[{type:'llm',loaded_instances:[{id:'local-model'}]}]}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const config={LMSTUDIO_BASE_URL:'http://127.0.0.1:'+server.address().port};
    await assert.rejects(discoverLMStudio(config),/401/);
    const [route]=await discoverLMStudio({...config,LMSTUDIO_API_KEY:'token-test'});
    const [chat]=localModes(route);
    const res=await upstreamRequest(chat,'hi',undefined,{instructions:'omit',tools:[{}]});
    await res.text();
    assert.equal(res.status,200);
    assert.deepEqual(seen.map(([url,auth])=>[url,auth]),[
      ['/api/v1/models',undefined],['/api/v1/models','Bearer token-test'],['/v1/responses','Bearer token-test']]);
    assert.deepEqual(seen[2][2],{model:'local-model',input:'hi',stream:true,store:false});
  } finally { server.close(); }
});

test('local chat keeps prior dialogue without desktop context, tool data or instructions',()=>{
  const [chat,tools]=localModes({prefix:'LMSTUDIO',alias:'local',model:'local'});
  const body={instructions:'system',tools:[{type:'function',name:'shell'}],input:[
    {role:'developer',content:'tools'}, {role:'user',content:'<environment_context>private'},
    {role:'user',content:'hello'}, {role:'assistant',phase:'commentary',content:'checking'},
    {type:'function_call_output',output:'data'}, {role:'assistant',content:'hi'},
    {role:'user',content:[{type:'input_text',text:'again'}]}]};
  const p=prepareCodexRequest(body,chat);
  assert.equal(chat.alias,'local');
  assert.notEqual(chat.alias,tools.alias);
  assert.deepEqual(p.input.map(i=>i.content[0].text),['hello','hi','again']);
  assert.deepEqual(p.tools,[]);
  assert.equal(p.instructions,undefined);
  assert.equal(prepareCodexRequest(body,tools).tools[0].name,'shell');
});

test('LM Studio discovers loaded chat instances only and keeps auth optional',async()=>{
  const values={LMSTUDIO_BASE_URL:'http://127.0.0.1:18999/v1'};
  const mock=async(url,options)=>{
    assert.equal(url.href,'http://127.0.0.1:18999/api/v1/models');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,values.LMSTUDIO_API_KEY?'Bearer test':undefined);
    return Response.json({models:[{type:'embedding',loaded_instances:[{id:'skip'}]},
      {type:'llm',loaded_instances:[]},{type:'llm',capabilities:{vision:true},loaded_instances:[{id:'local-9b'}]}]});
  };
  const models=await discoverLMStudio(values,mock);
  assert.equal(models.length,1);
  assert.equal(models[0].url.href,'http://127.0.0.1:18999/v1/responses');
  assert.equal(models[0].model,'local-9b');
  assert.ok(models[0].image);
  values.LMSTUDIO_API_KEY='test';
  assert.equal((await discoverLMStudio(values,mock))[0].alias,models[0].alias);
  await assert.rejects(discoverLMStudio({LMSTUDIO_BASE_URL:'http://example.com'},mock),/loopback/);
});

test('Chinese desktop startup uses local settings without a network preflight',()=>{
  const settings=desktopSettings(true,'',{},'zh-CN');
  assert.equal(settings.env.LANG,'zh_CN.UTF-8');
  assert.deepEqual(settings.flags,['--lang=zh-CN']);
  for (const file of ['desktop-settings.mjs','desktop-live.mjs','codex-windows.mjs']) {
    const source=readFileSync(new URL(file,import.meta.url),'utf8');
    assert.doesNotMatch(source,/ab\.chatgpt\.com|CODEXMM_LOCALE_CHECK|CODEXMM_DISCOVERY_DONE/);
  }
});

test('production desktop uses the saved language and normal networking', () => {
  const config = '[desktop]\r\nlocaleOverride = "zh-CN"\r\n[other]\r\nlocaleOverride = "fr"';
  const normal = desktopSettings(true,config,{DEEPSEEK_API_KEY:'private'},'en-US');
  assert.deepEqual(normal.flags,['--lang=zh-CN']);
  assert.equal(normal.env.HTTP_PROXY,undefined);
  assert.equal(normal.env.HTTPS_PROXY,undefined);
  assert.equal(normal.env.DEEPSEEK_API_KEY,undefined);
  assert.equal(desktopSettings(true,'',{},'zh-Hans-CN').locale,'zh-CN');
  assert.equal(desktopSettings(true,"[desktop]\nlocaleOverride = 'en-US'",{},'zh-CN').locale,'en-US');
  const custom = desktopSettings(true,'',{HTTPS_PROXY:'http://proxy.test:8000',NO_PROXY:'internal.test'},'zh-TW');
  assert.equal(custom.locale,'zh-TW');
  assert.equal(custom.env.HTTPS_PROXY,'http://proxy.test:8000');
  assert.equal(custom.env.NO_PROXY,'internal.test,localhost,127.0.0.1,::1');
  assert.equal(desktopSettings(false,'').env.HTTPS_PROXY,'http://127.0.0.1:1');
});
import {chatOptions, reasoningCatalog, upstreamRequest, configuredProviders, qwenCatalog, loadProviders} from './real-responses.mjs';

test('Qwen has a dedicated key and only lists general chat routes', async () => {
  const [q] = await loadProviders(true,{QWEN_API_KEY:'test'});
  assert.equal(q.url.href,'https://dashscope.aliyuncs.com/compatible-mode/v1/responses');
  assert.equal(q.apiKey,'test');
  assert.equal(q.secretKey,undefined);
  const models = qwenCatalog(q,['qwen4-max','qwen3.6-plus','qwen4-max','qwen3.7-text-embedding','qwen3.8-omni-flash-realtime','qwen3.5-ocr'].map(id=>({id})));
  assert.deepEqual(models.map(m=>m.alias),['lab-real/qwen3.6-plus','lab-real/qwen4-max']);
  assert.deepEqual(chatOptions(q,{}),{});
  assert.throws(()=>qwenCatalog(q,[]),/no compatible/);
});

test('independent provider configuration and incomplete Ark credentials', () => {
  const names = settings => configuredProviders(settings).map(p => p.prefix);
  const ark = {ARK_API_KEY:'a',ARK_ACCESS_KEY_ID:'b',ARK_SECRET_ACCESS_KEY:'c'};
  assert.deepEqual(names({}),[]);
  assert.deepEqual(names({DEEPSEEK_API_KEY:'key',ARK_API_KEY:'a'}),['DEEPSEEK']);
  assert.deepEqual(names(ark),['ARK']);
  assert.deepEqual(names({...ark,DEEPSEEK_API_KEY:'key'}),['DEEPSEEK','ARK']);
  assert.deepEqual(names({...ark,ARK_SECRET_ACCESS_KEY:' '}),[]);
});
import {prepareCodexRequest, requestChat} from './codex-responses.mjs';

test('desktop reasoning defaults and explicit overrides', () => {
  for (const prefix of ['DEEPSEEK','ARK']) {
    const provider = {prefix};
    assert.equal(reasoningCatalog(provider).default_reasoning_level,'xhigh');
    assert.equal(chatOptions(provider,{}).reasoning.effort,'max');
    assert.equal(chatOptions(provider,{reasoning:{effort:'low'}}).reasoning.effort,'low');
  }
  assert.equal(chatOptions({prefix:'ARK'},{}).thinking.type,'enabled');
  assert.deepEqual(reasoningCatalog({agent:true}).supported_reasoning_levels,[]);
});

test('no implicit reply cap, explicit budget and cancellation survive', async t => {
  t.mock.method(globalThis,'fetch',(_, options) => options);
  const signal = new AbortController().signal;
  const request = await upstreamRequest({},'hello',undefined,{},signal);
  assert.equal(request.signal,signal);
  assert.ok(!('max_output_tokens' in JSON.parse(request.body)));
  assert.equal(JSON.parse((await upstreamRequest({},'hello',20000)).body).max_output_tokens,20000);
});

test('forward host functions and long results without duplicating Queue actions', () => {
  const output = 'abc '.repeat(50000);
  const tools = ['new_host_tool','mcp__weixin_bridge__weixin_send_message'].map(name => ({name,type:'function'}));
  const input = [{type:'function_call',name:'new_host_tool',call_id:'1',arguments:'{}'},
    {type:'function_call_output',call_id:'1',output}];
  const result = prepareCodexRequest({input,tools},{},{useWeixinQueue:true});
  assert.deepEqual(result.tools,[tools[0]]);
  assert.equal(result.input[1].output,output);
});

const turn = (role,text) => ({type:'message',role,content:[{type:'input_text',text}]});
const tool = {type:'function',name:'lookup'};
const lookup = output => [{type:'function_call',call_id:'1',name:'lookup',arguments:'{}'},
  {type:'function_call_output',call_id:'1',output}];

function isolatedStore(t) {
  const root=mkdtempSync(join(tmpdir(),'handoff-test-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  return {root,begin:handoffStore(root),headers:{'thread-id':randomUUID()}};
}

test('all twelve directional switches restore only the matching thread after restart',t=>{
  const {root,begin}=isolatedStore(t);
  const models=['deepseek','doubao','cursor','antigravity'];
  const input=[turn('user','continue')];
  for (const from of models) for (const to of models) {
    if (from===to) continue;
    const headers={'thread-id':randomUUID()};
    const code=randomUUID();
    begin(headers,from,[turn('user','goal '+code)]).commit('Next: verify changes');
    const handoff=handoffStore(root)(headers,to,input);
    const routed=withHandoff(input,handoff);
    const prompt=agentPrompt({input:routed,tools:[]});
    assert.ok(prompt.text.includes(code));
    assert.match(prompt.text,/verify changes/);
    assert.equal(routed.at(-1),input[0]);
    assert.equal(routed[0].role,'assistant');
    assert.equal(begin({'thread-id':randomUUID()},to,input).memo,undefined);
  }
});

test('missing or conflicting identity, overlapping responses and cancellation cannot select another record',t=>{
  const {begin,headers}=isolatedStore(t);
  const other={'thread-id':randomUUID()};
  const start=(h,text)=>begin(h,'ds',[turn('user',text)]);
  const stale=start(headers,'stale'), b=start(other,'bravo'), a=start(headers,'alpha');
  a.commit('ok');b.commit('ok');stale.commit('late');
  const aborted=start(headers,'interrupted');aborted.cancel();aborted.commit('late');
  const resume=h=>begin(h,'ark',[turn('user','continue')]).memo?.content;
  assert.match(resume(headers),/alpha/);
  assert.doesNotMatch(resume(headers),/\b(?:bravo|stale|late|interrupted)\b/);
  assert.doesNotMatch(resume(other),/alpha/);
  assert.equal(resume({'session-id':headers['thread-id']}),undefined);
  assert.equal(resume({...headers,'x-codex-turn-metadata':JSON.stringify({thread_id:other['thread-id']})}),undefined);
  assert.equal(resume({'thread-id':'../other'}),undefined);
});

test('completed stream records bounded task state, not raw tools, keys or reasoning',async t=>{
  const {root,headers,begin}=isolatedStore(t);
  const handoff=begin(headers,'ds',[turn('user','必须验证 API_KEY=private123'),
    {type:'function_call',call_id:'abc',name:'apply_patch',arguments:JSON.stringify({input:'*** Update File: app.js\nprivate-patch'})},
    {type:'function_call_output',call_id:'abc',output:'private-output 16 tests passed'}]);
  const events=[{type:'response.reasoning_text.delta',delta:'private-reasoning'},
    {type:'response.output_text.delta',delta:'已完成修改，下一步发版'},
    {type:'response.completed',response:{output:[]}}];
  await relayCodexStream(new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')),
    {write(){}},{destinations:new Map(),handoff});
  const dir=join(root,'handoffs-v1');
  const stored=readFileSync(join(dir,readdirSync(dir)[0]),'utf8');
  assert.doesNotMatch(stored,/private/);
  assert.match(stored,/app\.js/);
  assert.match(stored,/16 tests passed/);
  assert.match(stored,/下一步发版/);
  assert.match(stored,/必须验证/);
});

test('failed streams and intermediate tool calls leave the last finished handoff intact',async t=>{
  const {headers,begin}=isolatedStore(t);
  begin(headers,'ds',[turn('user','first goal')]).commit('Next: test it');
  for(const event of [
    {type:'response.failed',response:{}},
    {type:'response.completed',response:{output:[{type:'function_call',name:'lookup'}]}}
  ]) {
    const handoff=begin(headers,'ark',[turn('user','not completed')]);
    const delta={type:'response.output_text.delta',delta:'partial answer'};
    await relayCodexStream(new Response([delta,event].map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')),
      {write(){}},{destinations:new Map(),handoff});
    handoff.cancel();
    const next=begin(headers,'cursor',[turn('user','continue')]);
    assert.match(next.memo.content,/Next: test it/);
    assert.doesNotMatch(next.memo.content,/not completed|partial answer/);
  }
});

test('a queued user message remains last and its tool outputs stay paired on handoff',t=>{
  const {headers,begin}=isolatedStore(t);
  begin(headers,'ds',[turn('user','old request')]).commit('finished');
  const input=[turn('user','【微信 · Test · WXBR 123456789abc】\ncontinue'),...lookup('current')];
  const routed=withHandoff(input,begin(headers,'cursor',input));
  assert.deepEqual(routed.slice(-3),input);
  const prompt=agentPrompt({input:routed,tools:[tool]});
  assert.match(prompt.text,/already a queued Weixin message/);
  assert.match(prompt.text,/old request/);
});

test('image rejection then generic Ark rejection drops converted old tools and preserves handoff',async t=>{
  const {begin,headers}=isolatedStore(t);
  begin(headers,'ds',[turn('user','remember TULIP-47')]).commit('ready');
  const old=turn('user','inspect');
  old.content.push({type:'input_image',image_url:'data:image/png;base64,YQ=='});
  const body={input:[old,...lookup('historical'.repeat(3000)),turn('user','recall')],tools:[tool]};
  const p={prefix:'ARK',image:true};
  const prepared=prepareCodexRequest(body,p);
  prepared.handoff=begin(headers,'ark',prepared.input);
  const requests=[];
  t.mock.method(globalThis,'fetch',(_,options)=>{
    requests.push(JSON.parse(options.body));
    return requests.length===3?new Response('ok'):Response.json({error:{code:'InvalidParameter',
      message:requests.length===1?'bad image':'bad input'}},{status:400});
  });
  const {upstream,failures}=await requestChat(p,body,prepared);
  assert.ok(upstream.ok);
  assert.deepEqual(failures.map(f=>f.retryMode),['omit_history_images','omit_old_tools']);
  assert.equal(failures[1].images,0);
  assert.equal(failures[1].toolOutputs,0);
  assert.match(JSON.stringify(requests[2]),/TULIP-47/);
  assert.doesNotMatch(JSON.stringify(requests[2]),/historicalhistorical|input_image/);
  assert.deepEqual(requests[2].input.at(-1),body.input.at(-1));
});

test('switching models preserves text and matches repeated call IDs without mutating stored history', () => {
  const body = {tools:[tool],input:[turn('user','one'),...lookup('red'),turn('assistant','first'),
    turn('user','two'),...lookup('blue'),turn('user','three')]};
  const original = structuredClone(body);
  for (const prefix of ['ARK','DEEPSEEK','ARK','DEEPSEEK']) {
    const {input} = prepareCodexRequest(body,{prefix});
    assert.equal(input[3].content[0].type,'output_text');
    assert.equal(input[1].call_id,input[2].call_id);
    assert.equal(input[5].call_id,input[6].call_id);
    assert.notEqual(input[1].call_id,input[5].call_id);
    assert.deepEqual(input.filter(i=>i.output).map(i=>i.output),['red','blue']);
    assert.deepEqual(body,original);
  }
});

test('rejected history retries once on the same model and preserves current tools and messages', async t => {
  const requests = [];
  t.mock.method(globalThis,'fetch',(_,options) => {
    requests.push(JSON.parse(options.body));
    return requests.length === 1 ? Response.json({error:{message:'invalid function_call secret-data'}},{status:400}) : new Response('ok');
  });
  const provider = {prefix:'DEEPSEEK',model:'flash'};
  const body = {tools:[tool],input:[turn('user','remember'),...lookup('old value'),turn('assistant','ok'),
    turn('user','recall'),...lookup('current')]};
  const {upstream,failures} = await requestChat(provider,body,prepareCodexRequest(body,provider),new AbortController().signal);
  assert.ok(upstream.ok);
  assert.equal(requests.length,2);
  assert.equal(requests[1].model,'flash');
  assert.equal(requests[1].input[0].content,'remember');
  assert.match(requests[1].input[1].content,/old value/);
  assert.equal(requests[1].input[2].content,'ok');
  assert.deepEqual(requests[1].input.slice(-3),requests[0].input.slice(-3));
  assert.deepEqual(requests[1].tools,requests[0].tools);
  assert.doesNotMatch(JSON.stringify(failures),/secret-data/);
});

test('observed Ark and DeepSeek HTTP 400 codes allow one history retry without logging user data', async t => {
  const body = {tools:[tool],input:[turn('user','one'),...lookup('private result'),turn('user','two')]};
  for (const [prefix,code,type] of [['ARK','InvalidParameter','BadRequest'],['DEEPSEEK','invalid_request_error','invalid_request_error']]) {
    const provider = {prefix};
    const fetch = t.mock.method(globalThis,'fetch',()=>Response.json({error:{code,type,message:'private detail'}},{status:400}));
    const {failures} = await requestChat(provider,body,prepareCodexRequest(body,provider));
    assert.deepEqual(failures.map(f=>f.toolOutputs),[1,0]);
    assert.doesNotMatch(JSON.stringify(failures),/private/);
    fetch.mock.restore();
  }
  const fetch = t.mock.method(globalThis,'fetch',()=>Response.json({error:{code:'InvalidParameter',param:'reasoning.effort'}},{status:400}));
  const {failures} = await requestChat({},body,prepareCodexRequest(body,{}));
  assert.equal(fetch.mock.callCount(),1);
  assert.equal(failures[0].field,'reasoning.effort');
});

test('image compatibility retry preserves current attachments and original chat', async t => {
  const photo = {type:'input_image',image_url:'data:image/png;base64,YQ=='};
  const old = turn('user','old caption'), current = turn('user','new caption');
  old.content.push(photo);
  current.content.push({...photo,image_url:'data:image/png;base64,Yg=='});
  const body = {input:[old,turn('assistant','old description'),current]};
  const provider = {prefix:'ARK',image:true};
  const requests = [];
  t.mock.method(globalThis,'fetch',(_,options) => {
    requests.push(JSON.parse(options.body));
    return Response.json({error:{message:'unsupported image'}},{status:400});
  });
  await requestChat(provider,body,prepareCodexRequest(body,provider));
  assert.equal(requests.length,2);
  assert.match(requests[1].input[0].content,/old caption/);
  assert.doesNotMatch(JSON.stringify(requests[1]),/YQ==/);
  assert.equal(requests[1].input[1].content,'old description');
  assert.deepEqual(requests[1].input.at(-1),current);
  assert.equal(old.content[1],photo);
});

test('text-only request is not blamed for an image error without image parts', async t => {
  t.mock.method(globalThis,'fetch',()=>Response.json({error:{code:'InvalidParameter',message:'image format'}},{status:400}));
  const body = {input:[turn('user','text only')]};
  const {failures} = await requestChat({},body,prepareCodexRequest(body,{}));
  assert.equal(failures.length,1);
  assert.equal(failures[0].images,0);
  assert.equal(failures[0].reason,'invalid_input');
});

test('text follow-up can recover when a second rejection points to old tool images', async t => {
  const photo = {type:'input_image',image_url:'data:image/png;base64,YQ=='};
  const body = {tools:[tool],input:[turn('user','look'),...lookup([photo]),turn('assistant','red'),turn('user','continue')]};
  const requests = [];
  t.mock.method(globalThis,'fetch',(_,options)=>{
    requests.push(JSON.parse(options.body));
    if (requests.length === 3) return new Response('ok');
    return Response.json({error:{code:'InvalidParameter',message:requests.length === 1 ? 'bad input' : 'invalid image'}},{status:400});
  });
  const {upstream,failures} = await requestChat({},body,prepareCodexRequest(body,{}));
  assert.ok(upstream.ok);
  assert.equal(failures[1].historyImages,1);
  assert.equal(failures[1].currentImages,0);
  assert.equal(failures[1].retryMode,'omit_history_images');
  assert.doesNotMatch(JSON.stringify(requests[2]),/YQ==/);
  assert.equal(requests[2].input.at(-1).content[0].text,'continue');
  assert.equal(requests[2].input.at(-2).content,'red');
});

test('images returned by active tools do not count as uploads or disappear', async t => {
  const body = {tools:[tool],input:[turn('user','inspect'),...lookup([{type:'input_image',image_url:'data:image/png;base64,YQ=='}])]};
  t.mock.method(globalThis,'fetch',()=>Response.json({error:{message:'image format'}},{status:400}));
  const {failures} = await requestChat({},body,prepareCodexRequest(body,{}));
  assert.equal(failures.length,1);
  assert.equal(failures[0].toolImages,1);
  assert.equal(failures[0].currentImages,0);
});

test('Ark repeated generic rejection rebuilds 1460 / 820 items from structured history', async t => {
  const input = Array.from({length:178},(_,i)=>turn(i%2?'assistant':'user','ok'));
  for (let i=0;i<8;i+=2) input[i].content.push({type:'input_image',image_url:'data:image/png;base64,YQ=='});
  input.push(turn('user','remember TULIP-47'),...Array.from({length:640},()=>lookup('private result')).flat(),turn('user','recall'));
  const body = {input,tools:[tool]}, provider = {prefix:'ARK',image:true};
  const requests = [];
  t.mock.method(globalThis,'fetch',(_,options)=>{
    requests.push(JSON.parse(options.body));
    return requests.length === 3 ? new Response('ok') :
      Response.json({error:{code:'InvalidParameter',type:'BadRequest',param:''}},{status:400});
  });
  const {upstream,failures} = await requestChat(provider,body,prepareCodexRequest(body,provider));
  assert.ok(upstream.ok);
  assert.deepEqual(failures.map(f=>[f.inputItems,f.historyImages,f.currentImages,f.toolOutputs,f.retryMode]),
    [[1460,4,0,640,'portable'],[820,4,0,0,'omit_old_tools']]);
  assert.equal(requests[2].input.length,181);
  assert.doesNotMatch(JSON.stringify(requests[2].input),/private result|input_image/);
  assert.match(JSON.stringify(requests[2].input),/TULIP-47/);
  assert.deepEqual(requests[2].input.at(-1),input.at(-1));
  assert.deepEqual(requests[2].tools,[tool]);
  assert.equal(input.length,1460);
});

test('DeepSeek non-JSON 550, transport failure and Doubao 413 retry only smaller history', async t => {
  const body={tools:[tool],input:[turn('user','earlier'),...lookup('x'.repeat(2100000)),
    turn('user','continue'),...lookup('current')]};
  for (const status of [550,0,413]) {
    const provider={prefix:status===413?'ARK':'DEEPSEEK'};
    const requests=[];
    const mock=t.mock.method(globalThis,'fetch',(_,opts)=>{
      requests.push(JSON.parse(opts.body));
      if (requests.length>1) return new Response('ok');
      if (!status) throw new TypeError('fetch failed: private input');
      return new Response('not JSON',{status});
    });
    const {upstream,failures}=await requestChat(provider,body,prepareCodexRequest(body,provider));
    mock.mock.restore();
    assert.ok(upstream.ok);
    assert.equal(requests.length,2);
    assert.equal(failures[0].httpStatus,status||502);
    assert.equal(failures[0].retryMode,'omit_old_tools');
    assert.doesNotMatch(JSON.stringify(failures),/private input/);
    assert.deepEqual(requests[1].input.slice(-3),requests[0].input.slice(-3));
  }
});

test('550 on historical images can shrink, but small replies, cancellation and provider errors do not retry',async t=>{
  const p={prefix:'DEEPSEEK',image:true};
  const old=turn('user','old');
  old.content.push({type:'input_image',image_url:'data:image/png;base64,YQ=='});
  const body={tools:[tool],input:[old,...lookup('x'.repeat(1024)),turn('user','now')]};
  const prepared=prepareCodexRequest(body,p);
  const mock=t.mock.method(globalThis,'fetch',()=>new Response('not JSON',{status:550}));
  const {failures}=await requestChat(p,body,prepared);
  assert.deepEqual(failures.map(f=>f.historyImages),[1,0]);
  assert.equal(failures[1].retryMode,undefined);
  mock.mock.restore();
  const denied=t.mock.method(globalThis,'fetch',()=>Response.json({error:{code:'quota'}},{status:550}));
  await requestChat(p,body,prepared);
  assert.equal(denied.mock.callCount(),1);
  await assert.rejects(requestChat(p,body,prepared,AbortSignal.abort()),{name:'AbortError'});
  assert.equal(denied.mock.callCount(),1);
});

test('oversize history is reduced before upload and never restored after rejection',async t=>{
  const body={tools:[tool],input:[turn('system','rules'),turn('user','old'),
    ...lookup('x'.repeat(17*1024*1024)),turn('assistant','saved'),turn('user','continue'),...lookup('now')]};
  const p={prefix:'DEEPSEEK'};
  const prepared=prepareCodexRequest(body,p);
  prepared.handoff={memo:turn('developer','memo')};
  const mock=t.mock.method(globalThis,'fetch',(_,opts)=>{
    assert.ok(opts.body.length<5000);
    assert.match(opts.body,/memo/);
    assert.match(opts.body,/rules/);
    assert.match(opts.body,/now/);
    return Response.json({error:{code:'invalid_request_error'}},{status:400});
  });
  const {preflight}=await requestChat(p,body,prepared);
  assert.ok(preflight.before>16*1024*1024 && preflight.after<5000);
  assert.equal(mock.mock.callCount(),1);
  assert.equal(body.input[3].output.length,17*1024*1024);
});

test('context overflow after switching preserves questions, answers, current calls and original history', async t => {
  const image = {type:'input_image',image_url:'data:image/png;base64,YQ=='};
  const old = turn('user','remember OPAL-58'), current = turn('user','recall');
  old.content.push(image);
  current.content.push(image);
  const body = {instructions:'rules',tools:[tool],input:[turn('system','rules'),old,
    ...Array.from({length:270},()=>lookup('large result'.repeat(100))).flat(),
    turn('assistant','OPAL-58 saved'),current,...lookup('current result')]};
  const original = structuredClone(body);
  const requests = [];
  t.mock.method(globalThis,'fetch',(_,options)=>{
    requests.push(JSON.parse(options.body));
    return requests.length === 1 ? Response.json({error:{code:'invalid_request_error',
      message:'maximum context length exceeded'}},{status:400}) : new Response('ok');
  });
  const provider = {prefix:'DEEPSEEK',model:'flash',image:true};
  const {upstream,failures} = await requestChat(provider,body,prepareCodexRequest(body,provider));
  assert.ok(upstream.ok);
  assert.equal(failures[0].retryMode,'omit_old_tools');
  assert.equal(failures[0].toolOutputs,271);
  assert.deepEqual(requests[1].input.slice(-3),requests[0].input.slice(-3));
  assert.equal(requests[1].instructions,'rules');
  assert.deepEqual(requests[1].tools,requests[0].tools);
  assert.equal(requests[1].input[1].content[0].text,'remember OPAL-58');
  assert.equal(requests[1].input[2].content[0].text,'OPAL-58 saved');
  assert.doesNotMatch(JSON.stringify(requests[1]),/large result/);
  assert.deepEqual(body,original);
});

test('persistent overflow drops older complete turns only and stops after two retries', async t => {
  const body = {tools:[tool],input:[turn('developer','rule'),turn('user','old'),...lookup('x'.repeat(2000)),
    turn('assistant','y'.repeat(2000)),turn('user','recent'),turn('assistant','answer'),turn('user','now')]};
  const requests = [];
  t.mock.method(globalThis,'fetch',(_,options)=>{
    requests.push(JSON.parse(options.body));
    return Response.json({error:{code:'context_length_exceeded'}},{status:400});
  });
  const {failures} = await requestChat({},body,prepareCodexRequest(body,{}));
  assert.deepEqual(failures.map(f=>f.retryMode),['omit_old_tools','recent_turns',undefined]);
  assert.deepEqual(requests[2].input.filter(i=>Array.isArray(i.content)).map(i=>i.content[0].text),
    ['rule','recent','answer','now']);
});

test('no retries for credentials, quota, irreducible context, transient or streamed responses', async t => {
  const provider = {prefix:'ARK'};
  const body = {input:[turn('user','old'),turn('user','new')]};
  for (const [status,message,count] of [[401,'',1],[429,'',1],[400,'context length exceeded',1],
    [502,'',1],[200,'',1],[422,'input[0]',2]]) {
    const fetch = t.mock.method(globalThis,'fetch',()=>Response.json({error:{type:'invalid_request_error',message}},{status}));
    await requestChat(provider,body,prepareCodexRequest(body,provider),new AbortController().signal);
    assert.equal(fetch.mock.callCount(),count);
    fetch.mock.restore();
  }
});
