import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {makeMock} from '../src/mock.mjs';
import {Router,registry} from '../src/router.mjs';
import {createRouterServer} from '../src/server.mjs';
const token='fixture-only';
async function listen(t,s){await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>s.close());return 'http://127.0.0.1:'+s.address().port;}
async function fixture(t,{fail=false,timeoutMs=3000,delay=30}={}){
  const a=await listen(t,makeMock({name:'developer',token,delay}));
  const b=await listen(t,makeMock({name:'reviewer',token,fail,delay}));
  const agents=registry([{id:'dev',endpoint:a+'/a2a/demo',tokenEnv:'T'},{id:'review',endpoint:b+'/a2a/demo',tokenEnv:'T'}],{T:token});
  const file=join(mkdtempSync(join(tmpdir(),'swarm-test-')),'runs.json');
  const router=new Router({agents,file,timeoutMs});
  return {router,agents,file};
}
async function wait(r){for(let i=0;i<100;i++){if(!['queued','running'].includes(r.status))return r;await sleep(30);}throw new Error('run not settled');}
test('two A2A agents run concurrently and persist results',async t=>{
  const {router,agents,file}=await fixture(t);
  const r=router.create({prompt:'review sample',agentIds:['dev','review'],requestId:'r1'});
  assert.equal(router.active,2);
  await wait(r);assert.equal(r.status,'completed');assert.equal(r.tasks.length,2);
  assert.match(r.tasks[0].text,/developer/);assert.match(r.tasks[1].text,/reviewer/);
  assert.equal(new Router({agents,file}).list()[0].status,'completed');
});
test('partial failure is visible, no auto retry',async t=>{
  const {router}=await fixture(t,{fail:true});
  const r=router.create({prompt:'review sample',agentIds:['dev','review'],requestId:'r1'});
  await wait(r);assert.equal(r.status,'partial');assert.equal(r.tasks[1].remoteState,'TASK_STATE_FAILED');
});
test('idempotency and agent allowlist',async t=>{
  const {router}=await fixture(t);
  const req={prompt:'review sample',agentIds:['dev'],requestId:'r1'};
  const one=router.create(req);assert.equal(router.create(req).id,one.id);
  assert.throws(()=>router.create({...req,prompt:'changed'}));
  assert.throws(()=>router.create({...req,agentIds:['unknown']}));
  await wait(one);
});
test('API authentication and bounded request',async t=>{
  const {router}=await fixture(t);
  const u=await listen(t,createRouterServer(router,token));
  assert.equal((await fetch(u+'/runs')).status,401);
  const headers={authorization:'Bearer '+token,'content-type':'application/json'};
  assert.equal((await fetch(u+'/runs',{method:'POST',headers,body:JSON.stringify({prompt:'x',requestId:'a',agentIds:['invalid']})})).status,400);
  const response=await fetch(u+'/runs',{method:'POST',headers,body:JSON.stringify({prompt:'x',requestId:'b',agentIds:['dev']})});
  assert.equal(response.status,202);const data=await response.json();await wait(router.runs.get(data.id));
  assert.equal((await fetch(u+'/runs/'+data.id,{headers})).status,200);
});
test('restart marks ambiguous in-flight work interrupted',async t=>{
  const {agents,file}=await fixture(t);
  writeFileSync(file,JSON.stringify([{id:'old',status:'running',tasks:[{state:'running'}]}]));
  const recovered=new Router({agents,file});assert.equal(recovered.runs.get('old').status,'interrupted');assert.equal(recovered.runs.get('old').tasks[0].state,'interrupted');
});
test('timeout is visible',async t=>{
  const {router}=await fixture(t,{timeoutMs:100,delay:1000});
  const r=router.create({prompt:'review sample',agentIds:['dev'],requestId:'r1'});
  await wait(r);assert.equal(r.status,'failed');assert.equal(r.tasks[0].state,'timeout');
});
