// Run synthetic benchmark turns through the existing private application under its normal quota.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import suite from "../research/persian-evaluation.json" with {type:"json"};
const [caseId,out]=process.argv.slice(2);
const scenario=suite.cases.find(c=>c.id===caseId);
const root=fileURLToPath(new URL("../",import.meta.url));
const relative=out?path.relative(root,out):"";
if(!scenario || !out || !path.isAbsolute(out) || !(path.isAbsolute(relative) || relative.startsWith(".."+path.sep)) ||
   fs.existsSync(out) || !process.env.EKAI_ACCESS_JWT) throw Error("Provide case ID, a new absolute private output path outside the checkout and an authorized Access JWT.");
const origin="https://iran-ekai-archive-pilot.poimu80.workers.dev";
const headers={"Cookie":"CF_Authorization="+process.env.EKAI_ACCESS_JWT};
const run={case:caseId,started:new Date().toISOString(),turns:[],grade:"ungraded"};
async function json(route,options={}){
  const r=await fetch(origin+route,{redirect:"manual",headers:{...headers,...(options.headers??{})},method:options.method,body:options.body,signal:AbortSignal.timeout(125000)});
  if(!r.ok || !r.headers.get("content-type")?.includes("application/json"))throw Error("access_or_service_"+r.status);
  return r.json();
}
try{
  const {usage}=await json("/api/operations");
  if(usage.limit-usage.used<scenario.turns.length) run.status="daily_budget_exhausted";
  else for(const question of scenario.turns){
    const start=performance.now();
    const r=await json("/api/chat",{method:"POST",headers:{"Content-Type":"application/json","Origin":origin,"X-Ekai-Chat":"1"},
      body:JSON.stringify({question,lang:"fa",use_model:true,allow_search:scenario.capability.includes("search")})});
    run.turns.push({method:r.method,status:r.status,ms:performance.now()-start,answer:r.answer,citations:r.citations,trace:r.trace});
    run.status=r.fallback_reason??"completed";
    if(r.fallback_reason) break;
  }
} catch(error){run.status=error.message;process.exitCode=1;}
fs.writeFileSync(out,JSON.stringify(run,null,2)+"\n",{flag:"wx",mode:0o600});
console.log(caseId,run.status,run.turns.length);
