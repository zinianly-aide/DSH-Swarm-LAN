import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {delegate} from './a2a.mjs';
import {AgentRegistry} from './registry.mjs';

export function registry(raw,env=process.env){return new AgentRegistry(raw,env);}
export class Router {
  constructor({agents,file,concurrency=2,timeoutMs=30000}){
    if(!Number.isInteger(concurrency)||concurrency<1||concurrency>8)throw new Error('Invalid concurrency');
    if(!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>600000)throw new Error('Invalid timeout');
    this.agents=agents;this.file=file;this.concurrency=concurrency;this.timeoutMs=timeoutMs;
    this.runs=new Map();this.pending=[];this.active=0;
    mkdirSync(dirname(file),{recursive:true});
    try{for(const r of JSON.parse(readFileSync(file,'utf8')))this.runs.set(r.id,r);}catch(e){if(e.code!=='ENOENT')throw e;}
    // Never replay possibly side-effecting work after restart.
    for(const r of this.runs.values())if(['queued','running'].includes(r.status)){
      for(const t of r.tasks)if(['queued','running'].includes(t.state))t.state='interrupted';
      r.status='interrupted';r.updatedAt=new Date().toISOString();
    }
    this.save();
  }
  save(){const tmp=this.file+'.tmp';writeFileSync(tmp,JSON.stringify([...this.runs.values()],null,2),{mode:0o600});renameSync(tmp,this.file);}
  list(){return [...this.runs.values()];}
  create({prompt,agentIds,capabilities,requestId}){
    if(typeof prompt!=='string'||!prompt.trim()||prompt.length>8000)throw new Error('Prompt must contain 1-8000 characters');
    if((agentIds===undefined)===(capabilities===undefined))throw new Error('Provide agentIds OR capabilities');
    const list=agentIds??capabilities;
    if(!Array.isArray(list)||!list.length||list.length>8||new Set(list).size!==list.length||list.some(x=>typeof x!=='string'))throw new Error('Select 1-8 unique agents or capabilities');
    if(typeof requestId!=='string'||!requestId||requestId.length>128)throw new Error('requestId required');
    const hash=createHash('sha256').update(JSON.stringify([prompt,agentIds??{capabilities}])).digest('hex');
    const prior=this.list().find(r=>r.requestId===requestId);
    if(prior){if(prior.hash!==hash)throw new Error('requestId reused with different payload');return prior;}
    if(this.runs.size>=500)throw new Error('POC store capacity reached');
    if(this.pending.length+list.length>64)throw new Error('Queue full');
    const tasks=[];
    if(agentIds){
      for(const id of agentIds){
        if(!this.agents.has(id)||!this.agents.usable(id))throw new Error('Unknown or unavailable agent: '+id);
        tasks.push({agentId:id,state:'queued',messageId:randomUUID()});
      }
    }else{
      const selected=this.agents.selectDistinct(capabilities);
      for(const [i,a] of selected.entries())tasks.push({agentId:a.id,capability:capabilities[i],state:'queued',messageId:randomUUID()});
    }
    const now=new Date().toISOString();
    const run={id:randomUUID(),requestId,hash,status:'queued',createdAt:now,updatedAt:now,prompt,tasks};
    this.runs.set(run.id,run);this.save();
    for(const task of tasks)this.pending.push({run,task});
    this.pump();return run;
  }
  finish(run){
    run.updatedAt=new Date().toISOString();
    if(run.tasks.every(t=>!['queued','running'].includes(t.state)))run.status=run.tasks.every(t=>t.state==='completed')?'completed':run.tasks.some(t=>t.state==='completed')?'partial':'failed';
    this.save();
  }
  pump(){
    // Fail unstarted work on an unavailable node. Never silently reroute side effects.
    for(let i=this.pending.length-1;i>=0;i--){
      const {run,task}=this.pending[i];
      if(!this.agents.usable(task.agentId)){
        this.pending.splice(i,1);task.state='failed';task.error='Agent unavailable before dispatch';this.finish(run);
      }
    }
    while(this.active<this.concurrency){
      const index=this.pending.findIndex(({task})=>this.agents.reserve(task.agentId));
      if(index<0)break;
      const [{run,task}]=this.pending.splice(index,1);this.active++;
      run.status='running';task.state='running';run.updatedAt=new Date().toISOString();this.save();
      this.execute(run,task).finally(()=>{this.agents.release(task.agentId);this.active--;this.pump();});
    }
  }
  async execute(run,task){
    try{
      const result=await delegate(this.agents.get(task.agentId),{prompt:run.prompt,contextId:run.id,messageId:task.messageId,timeoutMs:this.timeoutMs,onTask:id=>{task.remoteTaskId=id;this.save();}});
      Object.assign(task,result);
    }catch(e){task.state=e.name==='TimeoutError'?'timeout':'failed';task.error=String(e.message??e).slice(0,240);}
    this.finish(run);
  }
}
