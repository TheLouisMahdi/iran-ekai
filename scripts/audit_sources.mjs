// Bounded transport check for registry URLs. A successful HEAD does not establish parser access.
import fs from "node:fs";
const sources=JSON.parse(fs.readFileSync("data/data_sources.json")).sources;
const checked=[];
let cursor=0;
async function probe(){
  while(cursor<sources.length){
    const {source_id,url}=sources[cursor++];
    const at=new Date().toISOString();
    try {
      const response=await fetch(url,{method:"HEAD",redirect:"manual",signal:AbortSignal.timeout(6500)});
      await response.body?.cancel();
      checked.push({source_id,url,at,status:response.status,mime:response.headers.get("content-type")});
    } catch(error){checked.push({source_id,url,at,error:error.cause?.code??error.name});}
  }
}
await Promise.all([probe(),probe(),probe()]);
fs.writeFileSync("evidence/audit-source-transport.json",JSON.stringify({method:"HEAD manual redirects from audit workstation",checked:checked.sort((a,b)=>a.source_id.localeCompare(b.source_id))},null,2)+"\n");
