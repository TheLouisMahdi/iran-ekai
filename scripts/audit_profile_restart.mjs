import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import sci from "../deploy/cloudflare/official-seed.json" with {type:"json"};
const require=createRequire(import.meta.url);
const {Miniflare,convertV4MiniflareOptions}=require(path.resolve(process.argv[2]));
const state=fs.mkdtempSync(path.resolve("build","audit-profile-"));
const config=convertV4MiniflareOptions({scriptPath:path.resolve(process.argv[3]),modules:true,compatibilityDate:"2026-11-29",
  durableObjects:{INTELLIGENCE:{className:"IntelligenceArchive",useSQLite:true}},durableObjectsPersist:state});
config.resourcePersistencePath=state;
config.isolatedResourcePersistencePath=state;
const profile={monthly_income:30000000,monthly_essentials:15000000,liquid_savings:120000000,obligations:30000000,target_months:12,risk:"low"};
async function withArchive(fn){
  const runtime=new Miniflare(config);
  try{const ns=await runtime.getDurableObjectNamespace("INTELLIGENCE");
    await fn(ns.get(ns.idFromName("synthetic-audit")));
  }finally{await runtime.dispose();}
}
const send=(obj,route,payload)=>obj.fetch("https://do.invalid"+route,payload && {method:"POST",body:JSON.stringify(payload)});
await withArchive(async obj=>{if(!(await send(obj,"/profile",profile)).ok)throw Error("invalid_profile");});
await withArchive(async obj=>{
  const loaded=await (await send(obj,"/profile")).json();
  const response=await send(obj,"/profile/scenario",{annual_inflation_percent:Number(sci.twelve_month_percent)});
  const result=await response.json();
  if(result.essential_months_covered_now!==6 || loaded.risk!=="low")throw Error("recovery_or_math_failed");
  fs.writeFileSync("evidence/audit-profile-restart.json",JSON.stringify({scope:"Isolated workerd/SQLite restart, synthetic profile and actual SCI reference",
    status:response.status,period:sci.period,source:sci.source_url,digest:sci.payload_sha256,result},null,2)+"\n");
});
