import {createHash} from 'node:crypto';

const weixinQueueOwnedTools = new Set(['weixin_read_events', 'weixin_ack_events', 'weixin_send_message', 'weixin_download_attachment']);

const toolId = (namespace, name) => JSON.stringify([namespace ?? null, name]);

function mcpRouting(declaredTools, useWeixinQueue) {
  const mcpTools = new Map();
  const aliases = new Map();
  const destinations = new Map();

  function add(tool, namespace) {
    if (tool?.type !== 'function' || typeof tool.name !== 'string' || !tool.name) return;
    const weixinTool = namespace === 'mcp__weixin_bridge' ? tool.name
      : tool.name.startsWith('mcp__weixin_bridge__') ? tool.name.slice('mcp__weixin_bridge__'.length) : undefined;
    if (useWeixinQueue && weixinQueueOwnedTools.has(weixinTool)) return;
    const id = toolId(namespace, tool.name);
    if (aliases.has(id)) return;
    const digest = createHash('sha256').update(id).digest('hex').slice(0, 16);
    const stem = tool.name.replace(/[^a-z0-9_-]/gi, '_').slice(0, 42);
    const alias = `mcp_${stem}_${digest}`;
    if (destinations.has(alias)) throw Error('MCP tool alias collision');
    const {description, parameters, strict} = tool;
    mcpTools.set(alias, {type:'function', name:alias, description, parameters, strict});
    aliases.set(id, alias);
    destinations.set(alias, {name:tool.name, namespace});
  }

  for (const tool of declaredTools) {
    if (tool?.type === 'namespace' && /^mcp__/.test(tool.name ?? '')) {
      for (const child of Array.isArray(tool.tools) ? tool.tools : []) add(child, tool.name);
    } else if (tool?.type === 'function' && (/^mcp__/.test(tool.name ?? '') || /^mcp__/.test(tool.namespace ?? ''))) {
      add(tool, tool.namespace);
    }
  }
  return {mcpTools, aliases, destinations};
}

export function prepareCodexRequest(body, provider, {useWeixinQueue = false} = {}) {
  const declared = Array.isArray(body.tools) ? body.tools : [];
  const nativeFunctions = new Set(declared.filter(tool => tool?.type === 'function' &&
    typeof tool.name === 'string' && tool.name && !tool.namespace && !tool.name.startsWith('mcp__'))
    .map(tool => tool.name));
  const items = Array.isArray(body.input) ? body.input.filter(item => item && typeof item === 'object')
    : [{type:'message', role:'user', content:body.input}];
  const {mcpTools,aliases,destinations} = mcpRouting([
    ...declared, ...items.flatMap(item => item?.type === 'additional_tools' && Array.isArray(item.tools) ? item.tools : []),
  ], useWeixinQueue);
  const tools = declared.flatMap(tool => {
    if (tool?.type === 'function' && !tool.namespace && nativeFunctions.has(tool.name)) return [tool];
    if (tool.type !== 'custom' || tool.name !== 'apply_patch') return [];
    return [{type:'function', name:'apply_patch', description:tool.description,
      parameters:{type:'object', properties:{input:{type:'string', description:'The patch from *** Begin Patch through *** End Patch.'}},
        required:['input'], additionalProperties:false}}];
  });
  tools.push(...mcpTools.values());
  const wrapPatch = declared.some(tool => tool.type === 'custom' && tool.name === 'apply_patch');
  if (wrapPatch) nativeFunctions.add('apply_patch');
  const aliasFor = item => aliases.get(toolId(item.namespace, item.name));
  const isCall = item => ['function_call','custom_tool_call'].includes(item.type) && (nativeFunctions.has(item.name) || aliasFor(item));
  const isOutput = item => ['function_call_output','custom_tool_call_output'].includes(item.type);
  const outputs = new Set(items.filter(isOutput).map(item => item.call_id));
  const calls = new Set(items.filter(item => isCall(item) && outputs.has(item.call_id)).map(item => item.call_id));
  const input = items.flatMap(item => {
    if (isCall(item) && calls.has(item.call_id)) {
      const args = item.type === 'custom_tool_call' ? JSON.stringify({input:item.input}) : item.arguments;
      return [{type:'function_call', name:aliasFor(item) ?? item.name, call_id:item.call_id, arguments:args}];
    }
    if (isOutput(item) && calls.has(item.call_id)) {
      const output = Array.isArray(item.output) ? item.output.filter(part =>
        part.type === 'input_text' || (provider.image !== false && part.type === 'input_image')) : item.output;
      return [{type:'function_call_output',call_id:item.call_id,output:Array.isArray(output) && !output.length ? '' : output}];
    }
    if (item.type && item.type !== 'message') return [];
    if (!['user','assistant','developer','system'].includes(item.role)) return [];
    const content = Array.isArray(item.content) ? item.content.filter(part => {
      if (['input_text','output_text'].includes(part.type)) return typeof part.text === 'string';
      return provider.image !== false && part.type === 'input_image' && typeof part.image_url === 'string' &&
        /^data:image\/(?:png|jpeg|webp|gif);base64,[\w+/=]+$/.test(part.image_url);
    }) : item.content;
    if (!content?.length) return [];
    return [{type:'message',role:item.role,content}];
  });
  return {input, tools, wrapPatch, destinations, instructions:typeof body.instructions === 'string' ? body.instructions : undefined};
}

function asCustomPatch(item) {
  if (item?.type !== 'function_call' || item.name !== 'apply_patch') return item;
  const {arguments:args, ...rest} = item;
  let input = '';
  try { input = JSON.parse(args).input ?? ''; } catch { /* Incomplete arguments are replaced on the done event. */ }
  return {...rest, type:'custom_tool_call', input:typeof input === 'string' ? input : ''};
}

export async function relayCodexStream(upstream, downstream, {wrapPatch, destinations}) {
  const reader = upstream.body.pipeThrough(new TextDecoderStream());
  const patchItems = new Set();
  const toolNames = new Set();
  let terminalEvent, actualModel, responseId, pending = '';
  function mapItem(item) {
    if (item?.type !== 'function_call') return item;
    const target = destinations.get(item.name);
    const {namespace, ...wireItem} = item;
    if (target) return {...wireItem, ...target};
    return wrapPatch ? asCustomPatch(wireItem) : wireItem;
  }
  function forward(frame) {
    const lines = frame.split(/\r?\n/);
    const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
    if (!data || data === '[DONE]') return;
    let event;
    try { event = JSON.parse(data); } catch { return; }
    if (['response.completed','response.incomplete','response.failed','error'].includes(event.type)) {
      terminalEvent = event.type;
      actualModel = event.response?.model;
      responseId = event.response?.id;
    }
    if (event.item) {
      const normalized = mapItem(event.item);
      if (normalized.type === 'custom_tool_call' && event.item.type === 'function_call') patchItems.add(event.item.id);
      event.item = normalized;
    }
    if (event.type === 'response.output_item.done' && event.item?.name) toolNames.add(event.item.name);
    if (wrapPatch && event.type?.startsWith('response.function_call_arguments.') && patchItems.has(event.item_id)) return;
    if (Array.isArray(event.response?.output)) event.response.output = event.response.output.map(mapItem);
    downstream.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  }
  for await (const text of reader) {
    if (downstream.destroyed) break;
    const frames = (pending + text).split(/\r?\n\r?\n/);
    pending = frames.pop();
    for (const frame of frames) forward(frame);
  }
  if (pending && !downstream.destroyed) forward(pending);
  return {terminalEvent, actualModel, responseId, toolNames:[...toolNames]};
}
