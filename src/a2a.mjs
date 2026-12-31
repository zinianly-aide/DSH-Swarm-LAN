import { randomUUID } from 'node:crypto';
import { readResponseJSON } from './http.mjs';
import { setTimeout as sleep } from 'node:timers/promises';

const settled = new Set(['TASK_STATE_COMPLETED','TASK_STATE_FAILED','TASK_STATE_CANCELED','TASK_STATE_REJECTED','TASK_STATE_INPUT_REQUIRED','TASK_STATE_AUTH_REQUIRED']);
export async function rpc(agent, method, params, signal) {
  const id = randomUUID();
  const response = await fetch(agent.endpoint, {
    method:'POST', redirect:'error', signal,
    headers:{'content-type':'application/json','accept':'application/json','a2a-version':'1.0',...(agent.token ? {authorization:'Bearer '+agent.token} : {})},
    body:JSON.stringify({jsonrpc:'2.0',id,method,params})
  });
  if (!response.ok) throw new Error('A2A HTTP '+response.status);
  const body = await readResponseJSON(response);
  if (body.id !== id || body.jsonrpc !== '2.0') throw new Error('Invalid JSON-RPC response');
  if (body.error) throw new Error('A2A RPC '+body.error.code);
  if (!body.result) throw new Error('Missing A2A result');
  return body.result;
}
function textParts(parts = []) {
  return parts.filter(p=>typeof p.text==='string').map(p=>p.text).join('\n');
}
export async function delegate(agent, {prompt,contextId,messageId,timeoutMs=30000,onTask=()=>{}}, outerSignal) {
  const timeout=AbortSignal.timeout(timeoutMs);
  const signal=outerSignal?AbortSignal.any([outerSignal,timeout]):timeout;
  const result=await rpc(agent,'SendMessage',{message:{messageId,contextId,role:'ROLE_USER',parts:[{text:prompt}]}},signal);
  if(result.message) return {state:'completed',text:textParts(result.message.parts).slice(0,32000)};
  let task=result.task;
  if(!task?.id || !task.status?.state) throw new Error('Missing A2A task');
  onTask(task.id);
  const taskId=task.id;
  while(!settled.has(task.status.state)){
    await sleep(400,undefined,{signal}).catch(e=>{throw signal.reason??e;});
    const next=await rpc(agent,'GetTask',{id:taskId},signal);
    task=next.task??next;
    if(task.id!==taskId || !task.status?.state) throw new Error('Invalid task poll');
  }
  const state=task.status.state;
  const text=(task.artifacts??[]).map(a=>textParts(a.parts)).filter(Boolean).join('\n') || textParts(task.status.message?.parts);
  return {state:state==='TASK_STATE_COMPLETED'?'completed':state==='TASK_STATE_INPUT_REQUIRED'?'input_required':state==='TASK_STATE_AUTH_REQUIRED'?'auth_required':'failed',remoteState:state,remoteTaskId:taskId,text:text.slice(0,32000)};
}
