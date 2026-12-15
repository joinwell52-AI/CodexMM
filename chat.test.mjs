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
import {prepareCodexRequest} from './codex-responses.mjs';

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
