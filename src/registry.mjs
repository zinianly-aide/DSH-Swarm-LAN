import {readResponseJSON} from './http.mjs';

const ID=/^[A-Za-z0-9_-]{1,48}$/;
const CAP=/^[a-z][a-z0-9_.-]{0,63}$/;
function checkedUrl(value) {
  const u=new URL(value);
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.hash||u.search)throw new Error('Invalid agent URL');
  return u;
}
function caps(value=[]) {
  if(!Array.isArray(value)||value.length>32||new Set(value).size!==value.length||value.some(x=>typeof x!=='string'||!CAP.test(x)))throw new Error('Invalid capabilities');
  return [...value];
}
// Only operator-reviewed static endpoints, never URLs supplied by an Agent Card.
export class AgentRegistry extends Map {
  constructor(raw,env=process.env) {
    super();
    if(!Array.isArray(raw)||!raw.length||raw.length>32)throw new Error('Configure 1-32 agents');
    for(const a of raw){
      if(typeof a.id!=='string'||!ID.test(a.id)||this.has(a.id))throw new Error('Invalid or duplicate agent id');
      const endpoint=checkedUrl(a.endpoint);
      const card=a.cardUrl===undefined||a.cardUrl===null?null:checkedUrl(a.cardUrl);
      if(card&&card.origin!==endpoint.origin)throw new Error('Card URL must share approved endpoint origin');
      if(typeof a.tokenEnv!=='string'||!env[a.tokenEnv])throw new Error('Missing token for '+a.id);
      const maxConcurrency=a.maxConcurrency??1;
      if(!Number.isInteger(maxConcurrency)||maxConcurrency<1||maxConcurrency>8)throw new Error('Invalid agent concurrency');
      this.set(a.id,{id:a.id,endpoint:endpoint.href,cardUrl:card?.href??null,token:env[a.tokenEnv],capabilities:caps(a.capabilities),maxConcurrency,activeTasks:0,status:card?'unknown':'unverified',lastSeen:null,lastChecked:null,card:null,error:null});
    }
    this.inflight=null;
  }
  snapshot(){
    return [...this.values()].map(({id,capabilities,maxConcurrency,activeTasks,status,lastSeen,lastChecked,card,error})=>({id,capabilities,maxConcurrency,activeTasks,status,lastSeen,lastChecked,card,error}));
  }
  async probe(id){
    const a=this.get(id);
    if(!a)throw new Error('Unknown agent');
    if(!a.cardUrl)return a.status;
    a.lastChecked=new Date().toISOString();
    try{
      const res=await fetch(a.cardUrl,{redirect:'error',signal:AbortSignal.timeout(3000),headers:{accept:'application/json'}});
      if(!res.ok)throw new Error('Card HTTP '+res.status);
      const card=await readResponseJSON(res,262144);
      if(typeof card.name!=='string'||!card.name.trim()||!Array.isArray(card.skills)||!Array.isArray(card.supportedInterfaces))throw new Error('Invalid Agent Card');
      // Container DNS aliases may differ from the advertised origin. Never route to the advertised URL.
      const expected=new URL(a.endpoint);
      const iface=card.supportedInterfaces.find(i=>{
        if(i?.protocolBinding!=='JSONRPC'||i.protocolVersion!=='1.0')return false;
        try{return checkedUrl(i.url).pathname===expected.pathname;}catch{return false;}
      });
      if(!iface)throw new Error('A2A 1.0 JSONRPC endpoint path mismatch');
      a.card={name:card.name.slice(0,128),skillIds:card.skills.slice(0,32).filter(s=>typeof s?.id==='string').map(s=>s.id.slice(0,128)),protocolVersion:'1.0',advertisedOriginMatches:new URL(iface.url).origin===expected.origin};
      a.status='online';a.lastSeen=new Date().toISOString();a.error=null;
    }catch(e){
      a.status='offline';a.card=null;a.error=e.name==='TimeoutError'?'Card timed out':'Card unavailable or incompatible';
    }
    return a.status;
  }
  async refresh(){
    if(this.inflight)return this.inflight;
    const ids=[...this.keys()];
    this.inflight=(async()=>{
      let index=0;
      await Promise.all(Array.from({length:Math.min(4,ids.length)},async()=>{
        while(index<ids.length){const id=ids[index++];await this.probe(id);}
      }));
      return this.snapshot();
    })();
    try{return await this.inflight;}finally{this.inflight=null;}
  }
  usable(id){const a=this.get(id);return a&&['online','unverified'].includes(a.status);}
  reserve(id){
    const a=this.get(id);
    if(!this.usable(id)||a.activeTasks>=a.maxConcurrency)return false;
    a.activeTasks++;return true;
  }
  release(id){const a=this.get(id);if(a)a.activeTasks=Math.max(0,a.activeTasks-1);}
  candidates(capability){
    if(typeof capability!=='string'||!CAP.test(capability))throw new Error('Invalid capability');
    return [...this.values()].filter(a=>a.status==='online'&&a.capabilities.includes(capability)).sort((a,b)=>a.activeTasks/a.maxConcurrency-b.activeTasks/b.maxConcurrency||a.id.localeCompare(b.id));
  }
  selectDistinct(capabilities){
    const options=capabilities.map(c=>this.candidates(c));
    const owner=new Map(),assignment=new Map();
    // Augmenting paths avoid greedy failure when capabilities overlap.
    function assign(i,seen){
      for(const a of options[i]){
        if(seen.has(a.id))continue;seen.add(a.id);
        const previous=owner.get(a.id);
        if(previous===undefined||assign(previous,seen)){
          owner.set(a.id,i);assignment.set(i,a);return true;
        }
      }
      return false;
    }
    for(let i=0;i<options.length;i++)if(!assign(i,new Set()))throw new Error('No distinct healthy agent for '+capabilities[i]);
    return capabilities.map((_,i)=>assignment.get(i));
  }
}
