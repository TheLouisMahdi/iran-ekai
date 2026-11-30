import suite from "../../research/persian-evaluation.json" with {type:"json"};
import {runAgent,workersInference} from "./agent.mjs";

export const evaluationPrefix="evaluation-fa-v"+suite.version+":";
export function nextEvaluation(cursor={index:0,step:0}){
  const item=suite.cases[cursor.index];
  if(!item)return null;
  return {id:item.id,index:cursor.index,step:cursor.step,length:item.turns.length,question:item.turns[cursor.step],
    search:item.capability.includes("search"),history:cursor.history??[]};
}

export async function scheduledEvaluation(env,sources,request,scheduledTime){
  if(env.OWNER_LLM_ENABLED!=="1" || !env.INTELLIGENCE || !env.AI || env.EVALUATION_DISABLED==="1")return;
  const now=Date.now();
  if(Math.abs(now-scheduledTime)>300000)return;
  const inference=workersInference(env.AI,env.INTELLIGENCE_MODEL);
  if(!inference)return;
  const claim=await request("/claim",{kind:"evaluation",at:now,slot:Math.floor(scheduledTime/60000)});
  if(claim.status!=="granted")return;
  const {task}=claim;
  let result;
  try{
    result=await runAgent({inference,sources:{...sources,search:task.search,forecasts:()=>request("/forecasts")},question:task.question,
      lang:"fa",history:task.history});
  }catch{
    result={method:"unavailable",status:"hosted_inference_failed",model:inference.model};
  }
  await request("/finish",{ticket:claim.ticket,record:{question:task.question,result,date:new Date().toISOString()}});
}

export async function finishEvaluation(tx,task,record){
  const key=evaluationPrefix+task.id+":"+task.step;
  if(await tx.get(key)) return;
  const {result,question,date}=record;
  await tx.put(key,{id:task.id,step:task.step,question,date,grade:"ungraded",result});
  const more=task.step+1<task.length && typeof result.answer==="string";
  await tx.put(evaluationPrefix+"cursor",more?
    {index:task.index,step:task.step+1,history:[...task.history,{question,answer:result.answer}]}:
    {index:task.index+1,step:0});
}
