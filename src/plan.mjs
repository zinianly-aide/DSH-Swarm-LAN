// Experimental pure DAG kernel. Validates plans; does not execute them.
const ID=/^[A-Za-z0-9_-]{1,48}$/;
const CAP=/^[a-z][a-z0-9_.-]{0,63}$/;
export function validatePlan(plan) {
  const tasks=plan?.tasks;
  if(!Array.isArray(tasks)||!tasks.length||tasks.length>64)throw new Error('Plan requires 1-64 tasks');
  const ids=new Set(), deps=new Map();
  for(const task of tasks){
    if(!task||typeof task.id!=='string'||!ID.test(task.id)||ids.has(task.id))throw new Error('Invalid or duplicate task ID');
    if(typeof task.capability!=='string'||!CAP.test(task.capability))throw new Error('Invalid capability');
    if(typeof task.prompt!=='string'||!task.prompt.trim()||task.prompt.length>8000)throw new Error('Invalid task prompt');
    const d=task.dependsOn??[];
    if(!Array.isArray(d)||new Set(d).size!==d.length||d.some(x=>typeof x!=='string'))throw new Error('Invalid dependency list');
    ids.add(task.id);deps.set(task.id,new Set(d));
  }
  for(const d of deps.values())for(const id of d)if(!ids.has(id))throw new Error('Unknown dependency: '+id);
  const waves=[];
  while(deps.size){
    const wave=[...deps].filter(([,d])=>d.size===0).map(([id])=>id);
    if(!wave.length)throw new Error('Circular task dependency');
    waves.push(wave);
    for(const id of wave){deps.delete(id);for(const d of deps.values())d.delete(id);}
  }
  return {taskCount:tasks.length,waves};
}
export function runnableTasks(tasks){
  const byId=new Map(tasks.map(t=>[t.id,t]));
  return tasks.filter(t=>t.state==='queued'&&(t.dependsOn??[]).every(id=>byId.get(id)?.state==='completed'));
}
