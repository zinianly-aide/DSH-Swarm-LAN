import {makeMock} from '../src/mock.mjs';
import {createRouterServer} from '../src/server.mjs';
import {registry,Router} from '../src/router.mjs';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const token=randomBytes(16).toString('hex');
const servers=[];
async function start(server){
  await new Promise(r=>server.listen(0,'127.0.0.1',r));servers.push(server);
  return 'http://127.0.0.1:'+server.address().port;
}
try {
  const dev=await start(makeMock({name:'developer',token}));
  const review=await start(makeMock({name:'reviewer',token}));
  const router=new Router({agents:registry([{id:'dev',endpoint:dev+'/a2a/demo',cardUrl:dev+'/a2a/demo/agent-card.json',capabilities:['coding'],tokenEnv:'T'},{id:'review',endpoint:review+'/a2a/demo',cardUrl:review+'/a2a/demo/agent-card.json',capabilities:['testing'],tokenEnv:'T'}],{T:token}),file:join(mkdtempSync(join(tmpdir(),'swarm-demo-')),'runs.json')});
  const url=await start(createRouterServer(router,token));
  const headers={authorization:'Bearer '+token,'content-type':'application/json'};
  const nodes=await fetch(url+'/agents/probe',{method:'POST',headers}).then(r=>r.json());
  if(nodes.some(n=>n.status!=='online'))throw new Error('Mock cluster not ready');
  const created=await fetch(url+'/runs',{method:'POST',headers,body:JSON.stringify({prompt:'Review a toy application design',capabilities:['coding','testing'],requestId:randomUUID()})}).then(r=>r.json());
  let run;
  for(let i=0;i<100;i++){run=await fetch(url+'/runs/'+created.id,{headers}).then(r=>r.json());if(!['queued','running'].includes(run.status))break;await sleep(60);}
  console.log(JSON.stringify(run,null,2));if(run.status!=='completed')process.exitCode=1;
}finally{for(const s of servers)s.close();}
