import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {profile} from './platform.mjs';
import {sendAgentResponse} from './agent-providers.mjs';

const digest = s=>createHash('sha256').update(s).digest('hex');
export const customGroups = values=>Object.keys(values)
  .filter(k=>/^CUSTOM(?:_\d+)?_BASE_URL$/.test(k) && values[k]?.trim())
  .map(k=>k.slice(0,-9));

function routes(values,group) {
  const raw=values[group+'_BASE_URL']?.trim();
  const apiKey=values[group+'_API_KEY']?.trim();
  const models=[...new Set((values[group+'_MODEL_ID']||'').split(',').map(m=>m.trim()))];
  if (!raw || /[?#\\\s]/.test(raw) || !URL.canParse(raw) ||
      models.some(m=>!m || !/^[a-zA-Z0-9._:/@+-]+$/.test(m))) throw Error('settings');
  const url=new URL(raw);
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if (url.username || url.password || !(url.protocol==='https:' || local && url.protocol==='http:'))
    throw Error('settings');
  const path=url.pathname.replace(/\/+$/,'');
  const explicit=/\/(responses|chat\/completions)$/.test(path);
  url.pathname=explicit?path:(path||'/v1')+'/responses';
  return models.map(model=>({
    provider:'Custom',prefix:'CUSTOM',model,url,apiKey,image:false,auto:!explicit,
    alias:'lab-real/custom-'+digest(JSON.stringify([group,url.href,model])).slice(0,24),
  }));
}

const text = parts=>Array.isArray(parts)?parts.map(p=>p.text??'').join('\n'):String(parts??'');
function chatBody({input,instructions,model,tools,max_output_tokens}) {
  const messages=instructions?[{role:'system',content:instructions}]:[];
  for (const item of input) {
    if (item.type==='function_call') {
      if (!messages.at(-1)?.tool_calls) messages.push({role:'assistant',content:null,tool_calls:[]});
      messages.at(-1).tool_calls.push({id:item.call_id,type:'function',function:{name:item.name,arguments:item.arguments}});
    } else if (item.type==='function_call_output') {
      messages.push({role:'tool',tool_call_id:item.call_id,content:text(item.output)});
    } else messages.push({role:item.role==='developer'?'system':item.role,content:text(item.content)});
  }
  return {model,messages,stream:false,max_tokens:max_output_tokens,
    tools:tools?.map(({name,parameters,description})=>({type:'function',function:{name,parameters,description}}))};
}

// Both the probe and real conversations use the same conversion path.
export async function customRequest(route,body,signal,request=fetch) {
  const chat=route.url.pathname.endsWith('/chat/completions');
  const response=await request(route.url,{method:'POST',redirect:'error',signal,
    headers:{'Content-Type':'application/json',Accept:chat?'application/json':'text/event-stream',
      ...(route.apiKey?{Authorization:'Bearer '+route.apiKey}:{})},
    body:JSON.stringify(chat?chatBody(body):body)});
  if (!response.ok || !chat) return response;
  const choice=(await response.json()).choices?.[0];
  const message=choice?.message;
  if (!message || choice.finish_reason==='length') throw Error('invalid completion');
  const calls=(message.tool_calls??[]).map(c=>({
    type:'function_call',id:'fc_'+randomUUID(),call_id:c.id,name:c.function.name,
    arguments:c.function.arguments,status:'completed',
  }));
  if (!calls.length && !message.content?.trim()) throw Error('empty completion');
  const frames=[];
  sendAgentResponse({writeHead(){},write:s=>frames.push(s),end(){}},route.model,message.content??'',calls);
  return new Response(frames.join(''),{headers:{'Content-Type':'text/event-stream'}});
}

async function probe(route,request,signal) {
  const message=s=>({type:'message',role:'user',content:[{type:'input_text',text:s}]});
  async function run(input,tools) {
    const response=await customRequest(route,{model:route.model,input,stream:true,store:false,tools,
      tool_choice:tools?'auto':undefined},signal,request);
    if (!response.ok) {
      await response.body?.cancel();
      throw Error('HTTP '+response.status);
    }
    const events=(await response.text()).split(/\r?\n/).filter(l=>l.startsWith('data:')).flatMap(l=>{
      try{return [JSON.parse(l.slice(5))]}catch{return []}
    });
    if (!events.some(e=>e.type==='response.completed')) throw Error('invalid stream');
    const items=events.filter(e=>e.type==='response.output_item.done').map(e=>e.item);
    return {items,answer:items.filter(i=>i?.role==='assistant').map(i=>text(i.content)).join('')};
  }
  const token=randomUUID().slice(0,8);
  if (!(await run([message('Reply with only '+token)])).answer.includes(token)) throw Error('invalid reply');
  try {
    const tools=[{type:'function',name:'read_test_code',description:'Returns a test code.',
      parameters:{type:'object',properties:{},required:[],additionalProperties:false}}];
    const input=[message('Call read_test_code once, then reply with the returned code.')];
    const call=(await run(input,tools)).items.find(i=>i.type==='function_call');
    if (call?.name!=='read_test_code'||!call.call_id||Object.keys(JSON.parse(call.arguments)).length) return false;
    const output=randomUUID().slice(0,10);
    input.push({type:call.type,name:call.name,call_id:call.call_id,arguments:call.arguments},
      {type:'function_call_output',call_id:call.call_id,output});
    return (await run(input,tools)).answer.includes(output);
  } catch { return false; }
}

export async function discoverCustom(values,group='CUSTOM',{force=false,request=fetch,dir=profile}={}) {
  const list=routes(values,group);
  await mkdir(dir,{recursive:true,mode:0o700});
  const settled=await Promise.allSettled(list.map(async route=>{
    const file=join(dir,route.alias.split('/')[1]+'.json');
    const fingerprint=digest(JSON.stringify([route.alias,route.apiKey,route.auto,1]));
    let saved;
    if (!force) try {saved=JSON.parse(await readFile(file,'utf8'))} catch {}
    // Cache only the protocol and test result. Never load URLs or keys from the cache.
    const chatUrl=new URL(route.url.href.replace(/\/responses$/,'/chat/completions'));
    if (saved?.fingerprint===fingerprint && typeof saved.tools==='boolean') {
      if (route.auto && saved.chat) route.url=chatUrl;
    } else {
      const signal=AbortSignal.timeout(45000);
      let tools;
      try {tools=await probe(route,request,signal)}
      catch(error) {
        if (!route.auto || !/^(HTTP (400|404|405|415|422|501)|invalid stream)$/.test(error.message)) throw error;
        route.url=chatUrl;
        tools=await probe(route,request,signal);
      }
      saved={fingerprint,tools,chat:route.url.pathname.endsWith('/chat/completions')};
      const temp=file+'.'+randomUUID();
      await writeFile(temp,JSON.stringify(saved),{flag:'wx',mode:0o600});
      await rename(temp,file);
    }
    const zh=/^zh/i.test(process.env.CODEXMM_LANG||Intl.DateTimeFormat().resolvedOptions().locale);
    const mode=saved.tools?(zh?'工具':'Tools'):(zh?'纯聊天':'Chat only');
    return {...route,plainChat:!saved.tools,label:route.url.host+' · '+route.model+' · '+mode};
  }));
  const passed=settled.filter(r=>r.status==='fulfilled').map(r=>r.value);
  const failed=settled.find(r=>r.status==='rejected');
  if (failed && (force || !passed.length)) throw failed.reason;
  if (failed) console.warn(group+' skipped '+(list.length-passed.length)+' unverified model(s).');
  return passed;
}
