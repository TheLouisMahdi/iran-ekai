// Usage: node scripts/audit_performance.mjs <reference worktree> <capture directory>
import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
const roots=[path.resolve(process.argv[2]),process.cwd()];
const raw=fs.readFileSync(path.resolve(process.argv[3],"usd.json"));
const digest=createHash("sha256").update(raw).digest("hex");
const receipts=[];
for(const root of roots){
  const file=p=>path.join(root,"deploy/cloudflare",p);
  const artifact=JSON.parse(fs.readFileSync(file("prediction-models.json")));
  if(digest!==artifact.sources.usd.sha256)throw Error("capture_hash_mismatch");
  const load=performance.now();
  const {updatePredictions}=await import(pathToFileURL(file("prediction-service.mjs")).href);
  const module_load_ms=performance.now()-load;
  const now=Date.parse(artifact.sources.usd.retrieved);
  const clock=Date.now, network=globalThis.fetch;
  const times=[];let ids,issueProjection,api_full_book_bytes;
  const cpu=process.cpuUsage();
  try{
    Date.now=()=>now;
    globalThis.fetch=async()=>new Response(raw,{headers:{"content-type":"application/json"}});
    for(let i=0;i<105;i++){
      const data=new Map();
      const store={get:k=>data.get(k),put:(k,v)=>data.set(k,v),delete:k=>data.delete(k),
        list:({prefix,limit})=>new Map([...data].filter(([k])=>k.startsWith(prefix)).slice(0,limit)),transaction:f=>f(store)};
      const t=performance.now();
      const result=await (await updatePredictions(store,"usd")).json();
      if(result.status!=="issued")throw Error(result.reason);
      if(i>=5) times.push(performance.now()-t);
      const issues=[...data].filter(([k])=>k.startsWith("issue:")).map(([,r])=>r);
      ids=issues.map(r=>r.id);issueProjection=issues.map(r=>[r.id,r.point,r.intervals]);
      api_full_book_bytes=Buffer.byteLength(JSON.stringify(issues));
    }
  } finally{Date.now=clock;globalThis.fetch=network;}
  const sorted=times.sort((a,b)=>a-b);
  receipts.push({version:artifact.version,module_load_ms,n:times.length,p50:sorted[49],p95:sorted[94],p99:sorted[98],
    cpu_us:process.cpuUsage(cpu),peak_process_rss_kib:process.resourceUsage().maxRSS,api_full_book_bytes,ids,
    point_interval_sha256:createHash("sha256").update(JSON.stringify(issueProjection)).digest("hex")});
}
fs.writeFileSync("evidence/audit-workstation-performance.json",JSON.stringify({method:"Sequential same-process module import and 100 measured real-capture USD daily jobs per version after five warmups, in-memory storage and network replay; RSS is cumulative process high water",before:receipts[0],after:receipts[1]},null,2)+"\n");
