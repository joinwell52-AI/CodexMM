import test from 'node:test';
import assert from 'node:assert/strict';
import {desktopSettings} from './desktop-settings.mjs';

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
import {chatOptions, reasoningCatalog, upstreamRequest, configuredProviders} from './real-responses.mjs';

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

test('no retries for credentials, quota, overlong context, transient or streamed responses', async t => {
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
