import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {registry,Router} from './router.mjs';
import {authorized,respond,readJSON} from './http.mjs';
export function createRouterServer(router,token){
  if(!token)throw new Error('ROUTER_TOKEN required');
  return createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/healthz'&&req.method==='GET')return respond(res,200,{ok:true});
    if(!authorized(req,token))return respond(res,401,{error:'unauthorized'});
    if(req.method==='GET'&&path==='/agents')return respond(res,200,[...router.agents.keys()]);
    if(req.method==='GET'&&path==='/runs')return respond(res,200,router.list());
    if(req.method==='GET'&&path.startsWith('/runs/')){
      const run=router.runs.get(path.slice(6));return respond(res,run?200:404,run??{error:'not found'});
    }
    if(req.method==='POST'&&path==='/runs'){
      try{const b=await readJSON(req);return respond(res,202,router.create(b));}catch(e){return respond(res,400,{error:String(e.message).slice(0,240)});}
    }
    return respond(res,404,{error:'not found'});
  });
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
  const agents=registry(JSON.parse(readFileSync(process.env.AGENTS_FILE??'config/agents.local.json','utf8')));
  const router=new Router({agents,file:process.env.STATE_FILE??'data/runs.json',concurrency:Number(process.env.CONCURRENCY??2),timeoutMs:Number(process.env.TASK_TIMEOUT_MS??30000)});
  const server=createRouterServer(router,process.env.ROUTER_TOKEN);
  server.listen(Number(process.env.PORT??8780),process.env.BIND_HOST??'127.0.0.1',()=>console.log('router ready'));
}
