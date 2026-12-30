import { randomUUID, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { delegate } from './a2a.mjs';

export function registry(raw,env=process.env){
  if(!Array.isArray(raw)||!raw.length||raw.length>32) throw new Error('Configure 1-32 agents');
  const map=new Map();
  for(const a of raw){
    if(!/^[a-zA-Z0-9_-]{1,48}$/.test(a.id)||map.has(a.id)) throw new Error('Invalid or duplicate agent id');
    const u=new URL(a.endpoint);
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.hash||u.search) throw new Error('Invalid agent endpoint');
    if(typeof a.tokenEnv!=='string'||!env[a.tokenEnv]) throw new Error('Missing token for '+a.id);
    map.set(a.id,{id:a.id,endpoint:u.href,token:env[a.tokenEnv]});
  }
  return map;
}
export class Router {
  constructor({agents,file,concurrency=2,timeoutMs=30000}){
    if(!Number.isInteger(concurrency)||concurrency<1||concurrency>8)throw new Error('Invalid concurrency');
    if(!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>600000)throw new Error('Invalid timeout');
    this.agents=agents; this.file=file; this.concurrency=concurrency; this.timeoutMs=timeoutMs;
    this.runs=new Map(); this.pending=[]; this.active=0;
    mkdirSync(dirname(file),{recursive:true});
    try {for(const r of JSON.parse(readFileSync(file,'utf8')))this.runs.set(r.id,r);}catch(e){if(e.code!=='ENOENT')throw e;}
    // Do not replay a potentially side-effecting task on restart.
    for(const r of this.runs.values()){
      if(['queued','running'].includes(r.status)){
        for(const t of r.tasks)if(['queued','running'].includes(t.state))t.state='interrupted';
        r.status='interrupted';r.updatedAt=new Date().toISOString();
      }
    }
    this.save();
  }
  save(){const tmp=this.file+'.tmp';writeFileSync(tmp,JSON.stringify([...this.runs.values()],null,2),{mode:0o600});renameSync(tmp,this.file);}
  list(){return [...this.runs.values()];}
  create({prompt,agentIds,requestId}){
    if(typeof prompt!=='string'||!prompt.trim()||prompt.length>8000)throw new Error('Prompt must contain 1-8000 characters');
    if(!Array.isArray(agentIds)||!agentIds.length||agentIds.length>8||new Set(agentIds).size!==agentIds.length||agentIds.some(id=>!this.agents.has(id)))throw new Error('Select 1-8 unique configured agents');
    if(typeof requestId!=='string'||!requestId||requestId.length>128)throw new Error('requestId required');
    const hash=createHash('sha256').update(JSON.stringify([prompt,agentIds])).digest('hex');
    const prior=this.list().find(r=>r.requestId===requestId);
    if(prior){if(prior.hash!==hash)throw new Error('requestId reused with different payload');return prior;}
    if(this.runs.size>=500)throw new Error('POC store capacity reached');
    if(this.pending.length+agentIds.length>64)throw new Error('Queue full');
    const now=new Date().toISOString();
    const run={id:randomUUID(),requestId,hash,status:'queued',createdAt:now,updatedAt:now,prompt,tasks:agentIds.map(id=>({agentId:id,state:'queued',messageId:randomUUID()}))};
    this.runs.set(run.id,run);this.save();
    for(const task of run.tasks)this.pending.push({run,task});
    this.pump();return run;
  }
  pump(){
    while(this.active<this.concurrency&&this.pending.length){
      const {run,task}=this.pending.shift();this.active++;
      run.status='running';task.state='running';run.updatedAt=new Date().toISOString();this.save();
      this.execute(run,task).finally(()=>{this.active--;this.pump();});
    }
  }
  async execute(run,task){
    try {
      const result=await delegate(this.agents.get(task.agentId),{prompt:run.prompt,contextId:run.id,messageId:task.messageId,timeoutMs:this.timeoutMs,onTask:id=>{task.remoteTaskId=id;this.save();}});
      Object.assign(task,result);
    } catch(e){task.state=e.name==='TimeoutError'?'timeout':'failed';task.error=String(e.message??e).slice(0,240);}
    run.updatedAt=new Date().toISOString();
    if(run.tasks.every(t=>!['queued','running'].includes(t.state))){
      run.status=run.tasks.every(t=>t.state==='completed')?'completed':run.tasks.some(t=>t.state==='completed')?'partial':'failed';
    }
    this.save();
  }
}
