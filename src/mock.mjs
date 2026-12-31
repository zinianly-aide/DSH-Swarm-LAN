import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {authorized,respond,readJSON} from './http.mjs';
export function makeMock({name,token,delay=30,fail=false,cardVersion='1.0'}){
  const tasks=new Map();
  return createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/healthz')return respond(res,200,{ok:true,name});
    if(req.method==='GET'&&path==='/a2a/demo/agent-card.json'){
      return respond(res,200,{name,skills:[{id:'review',name:'Review'}],supportedInterfaces:[{url:'http://'+req.headers.host+'/a2a/demo',protocolBinding:'JSONRPC',protocolVersion:cardVersion}]});
    }
    if(!authorized(req,token))return respond(res,401,{error:'unauthorized'});
    if(req.method!=='POST'||path!=='/a2a/demo')return respond(res,404,{error:'not found'});
    let rpc;
    try{rpc=await readJSON(req);}catch{return respond(res,400,{error:'invalid json'});}
    const base={jsonrpc:'2.0',id:rpc.id};
    if(rpc.method==='SendMessage'){
      const m=rpc.params?.message;
      if(m?.role!=='ROLE_USER'||!m.messageId||typeof m.parts?.[0]?.text!=='string')return respond(res,200,{...base,error:{code:-32602,message:'invalid message'}});
      const id=randomUUID(),t={id,contextId:m.contextId,status:{state:'TASK_STATE_WORKING',timestamp:new Date().toISOString()}};
      tasks.set(id,t);
      setTimeout(()=>{t.status={state:fail?'TASK_STATE_FAILED':'TASK_STATE_COMPLETED',timestamp:new Date().toISOString()};t.artifacts=[{artifactId:randomUUID(),parts:[{text:name+' reviewed: '+m.parts[0].text.slice(0,500)}]}];},delay);
      return respond(res,200,{...base,result:{task:t}});
    }
    if(rpc.method==='GetTask'){
      const task=tasks.get(rpc.params?.id);
      return respond(res,200,task?{...base,result:task}:{...base,error:{code:-32001,message:'not found'}});
    }
    return respond(res,200,{...base,error:{code:-32601,message:'method not found'}});
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(!process.env.AGENT_TOKEN)throw new Error('AGENT_TOKEN required');
  makeMock({name:process.env.AGENT_NAME??'mock',token:process.env.AGENT_TOKEN}).listen(Number(process.env.PORT??8791),process.env.BIND_HOST??'127.0.0.1');
}
