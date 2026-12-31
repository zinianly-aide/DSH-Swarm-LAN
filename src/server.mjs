import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {registry,Router} from './router.mjs';
import {authorized,respond,readJSON} from './http.mjs';
import {validatePlan} from './plan.mjs';

export function createRouterServer(router,token){
  if(!token)throw new Error('ROUTER_TOKEN required');
  return createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/healthz'&&req.method==='GET')return respond(res,200,{ok:true});
    if(!authorized(req,token))return respond(res,401,{error:'unauthorized'});
    try{
      if(req.method==='GET'&&path==='/agents')return respond(res,200,[...router.agents.keys()]);
      if(req.method==='GET'&&path==='/agents/status')return respond(res,200,router.agents.snapshot());
      if(req.method==='POST'&&path==='/agents/probe'){
        const result=await router.agents.refresh();router.pump();return respond(res,200,result);
      }
      if(req.method==='POST'&&path==='/plans/validate')return respond(res,200,validatePlan(await readJSON(req)));
      if(req.method==='GET'&&path==='/runs')return respond(res,200,router.list());
      if(req.method==='GET'&&path.startsWith('/runs/')){
        const run=router.runs.get(path.slice(6));return respond(res,run?200:404,run??{error:'not found'});
      }
      if(req.method==='POST'&&path==='/runs')return respond(res,202,router.create(await readJSON(req)));
      return respond(res,404,{error:'not found'});
    }catch(e){return respond(res,400,{error:String(e.message).slice(0,240)});}
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const agents=registry(JSON.parse(readFileSync(process.env.AGENTS_FILE??'config/agents.local.json','utf8')));
  const router=new Router({agents,file:process.env.STATE_FILE??'data/runs.json',concurrency:Number(process.env.CONCURRENCY??2),timeoutMs:Number(process.env.TASK_TIMEOUT_MS??30000)});
  const server=createRouterServer(router,process.env.ROUTER_TOKEN);
  const interval=Number(process.env.PROBE_INTERVAL_MS??15000);
  if(!Number.isInteger(interval)||interval<5000||interval>300000)throw new Error('Invalid PROBE_INTERVAL_MS');
  const refresh=async()=>{try{await agents.refresh();router.pump();}catch{console.error('Agent refresh failed');}};
  const timer=setInterval(refresh,interval);timer.unref();
  server.on('close',()=>clearInterval(timer));
  server.listen(Number(process.env.PORT??8780),process.env.BIND_HOST??'127.0.0.1',()=>{console.log('router ready');void refresh();});
}
