import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {makeMock} from '../src/mock.mjs';
import {registry,Router} from '../src/router.mjs';
import {createRouterServer} from '../src/server.mjs';
import {validatePlan,runnableTasks} from '../src/plan.mjs';
import {readResponseJSON} from '../src/http.mjs';
const token='test-only-secret';
async function listen(t,s){await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>s.close());return 'http://127.0.0.1:'+s.address().port;}
async function makeAgent(t,id,capability,opts={}){
  const url=await listen(t,makeMock({name:id,token,...opts}));
  return {id,endpoint:url+'/a2a/demo',cardUrl:url+'/a2a/demo/agent-card.json',capabilities:[capability],maxConcurrency:1,tokenEnv:'T'};
}
function createRouter(agents){return new Router({agents,file:join(mkdtempSync(join(tmpdir(),'cluster-test-')),'runs.json')});}
async function wait(r){for(let i=0;i<100;i++){if(!['queued','running'].includes(r.status))return;await sleep(35);}throw new Error('not settled');}

test('A2A card discovery, capability selection and auth-safe status',async t=>{
  const raw=[await makeAgent(t,'dev','coding'),await makeAgent(t,'review','testing')];
  const agents=registry(raw,{T:token});
  assert.equal(agents.get('dev').status,'unknown');
  const router=createRouter(agents);
  assert.throws(()=>router.create({prompt:'x',capabilities:['coding'],requestId:'early'}),/healthy/);
  await agents.refresh();
  assert.equal(agents.get('dev').status,'online');
  assert.equal(agents.get('dev').card.protocolVersion,'1.0');
  assert.ok(!JSON.stringify(agents.snapshot()).includes(token));
  const request={prompt:'review design',capabilities:['coding','testing'],requestId:'r1'};
  const run=router.create(request);
  assert.deepEqual(run.tasks.map(x=>x.agentId),['dev','review']);
  await wait(run);assert.equal(run.status,'completed');
  assert.equal(router.create(request).id,run.id);
  assert.equal(agents.get('dev').activeTasks,0);
});
test('per-agent concurrency and distinct healthy routing',async t=>{
  const agents=registry([await makeAgent(t,'dev','coding',{delay:200})],{T:token});
  await agents.refresh();
  const router=createRouter(agents);
  const a=router.create({prompt:'one',agentIds:['dev'],requestId:'r1'});
  const b=router.create({prompt:'two',agentIds:['dev'],requestId:'r2'});
  assert.equal(a.status,'running');assert.equal(b.status,'queued');
  assert.equal(router.active,1);assert.equal(agents.get('dev').activeTasks,1);
  await wait(a);await wait(b);assert.equal(b.status,'completed');
});
test('invalid protocol card is offline and cannot be selected',async t=>{
  const agents=registry([await makeAgent(t,'old','coding',{cardVersion:'0.3'})],{T:token});
  await agents.refresh();
  assert.equal(agents.get('old').status,'offline');
  assert.throws(()=>createRouter(agents).create({prompt:'x',capabilities:['coding'],requestId:'r1'}));
});
test('card URLs cannot escape configured endpoint origin',()=>{
  assert.throws(()=>registry([{id:'a',endpoint:'http://node-a.invalid/a2a/one',cardUrl:'http://node-b.invalid/card',tokenEnv:'T'}],{T:token}),/origin/);
});
test('API node probe, status, and plan validation',async t=>{
  const agents=registry([await makeAgent(t,'dev','coding')],{T:token});
  const u=await listen(t,createRouterServer(createRouter(agents),token));
  const headers={authorization:'Bearer '+token,'content-type':'application/json'};
  assert.equal((await fetch(u+'/agents/status')).status,401);
  const probe=await fetch(u+'/agents/probe',{method:'POST',headers}).then(r=>r.json());
  assert.equal(probe[0].status,'online');
  const status=await fetch(u+'/agents/status',{headers}).then(r=>r.json());
  assert.equal(status[0].id,'dev');assert.ok(!JSON.stringify(status).includes(token));
  assert.equal((await fetch(u+'/plans/validate',{method:'POST',headers,body:JSON.stringify({tasks:[{id:'a',prompt:'review',capability:'coding'}]})})).status,200);
});
test('DAG waves, cycle rejection and failed dependency blocking',()=>{
  const tasks=[{id:'design',capability:'architecture',prompt:'design',state:'completed'},{id:'code',capability:'coding',prompt:'code',dependsOn:['design'],state:'queued'},{id:'test',capability:'testing',prompt:'test',dependsOn:['code'],state:'queued'}];
  assert.deepEqual(validatePlan({tasks}).waves,[['design'],['code'],['test']]);
  assert.deepEqual(runnableTasks(tasks).map(t=>t.id),['code']);
  tasks[1].state='failed';assert.deepEqual(runnableTasks(tasks),[]);
  assert.throws(()=>validatePlan({tasks:[{...tasks[0],dependsOn:['test']},...tasks.slice(1)]}),/Circular/);
});
test('response limit is enforced',async()=>{
  await assert.rejects(readResponseJSON(new Response(JSON.stringify({data:'x'.repeat(200)})),100),/too large/);
});

test('overlapping capability matching does not reject a feasible assignment',async t=>{
  const a=await makeAgent(t,'a','coding'),b=await makeAgent(t,'b','coding');
  a.capabilities.push('testing');
  const agents=registry([a,b],{T:token});await agents.refresh();
  const run=createRouter(agents).create({prompt:'review design',capabilities:['coding','testing'],requestId:'match'});
  assert.deepEqual(run.tasks.map(x=>x.agentId),['b','a']);await wait(run);assert.equal(run.status,'completed');
});
