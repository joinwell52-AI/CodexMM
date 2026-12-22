import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {requestChat,prepareCodexRequest} from '../codex-responses.mjs';
// Issue #1: actual HTTP uploads to loopback only, with synthetic image data.
const server=createServer(async(req,res)=>{
  let bytes=0;
  for await(const data of req) bytes+=data.length;
  requests.push(bytes);
  if(bytes>2*1024*1024) res.writeHead(status).end('Request rejected');
  else res.writeHead(200,{'Content-Type':'text/event-stream'}).end('data: {"type":"response.completed"}\n\n');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let status,requests;
try {
  for(const prefix of ['DEEPSEEK','ARK']) for(const len of [1227000,16000]){
    requests=[];
    status=prefix==='ARK'?413:550;
    const p={prefix,image:true,model:'fixture',url:new URL('http://127.0.0.1:'+server.address().port)};
    const input=Array.from({length:609},(_,i)=>({type:'message',role:i%2?'assistant':'user',content:'old '+i}));
    const url='data:image/png;base64,'+'A'.repeat(len);
    for(let i=0;i<1177;i++){
      const call_id='call_'+i;
      input.push({type:'function_call',name:'lookup',call_id,arguments:'{}'},
        {type:'function_call_output',call_id,output:i<175?[{type:'input_image',image_url:url}]:'old'});
    }
    input.push({type:'message',role:'user',content:'continue'});
    const body={input,tools:[{type:'function',name:'lookup'}]};
    const result=await requestChat(p,body,prepareCodexRequest(body,p));
    assert.match(await result.upstream.text(),/response.completed/);
    assert.equal(requests.length,len>16000?1:2);
    assert.equal(input.length,2964);
    assert.equal(input[610].output[0].image_url,url);
    assert.ok(requests.at(-1)<50000);
    if(len>16000) assert.ok(result.preflight.before>214000000);
    else assert.equal(result.failures[0].httpStatus,status);
  }
} finally {server.close();}
