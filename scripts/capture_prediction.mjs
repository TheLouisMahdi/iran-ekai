import fs from "node:fs/promises";
import path from "node:path";
import {targets,historyUrl,readSeries} from "../deploy/cloudflare/prediction-core.mjs";
import {download,sha256} from "../deploy/cloudflare/retrieval.mjs";

const dest=process.argv[2]??"build/prediction-input";
await fs.mkdir(dest,{recursive:true});
for(const target of targets){
  const bytes=await download(historyUrl(target),1000000,20000,/^application\/json\b/i);
  const at=new Date();
  const {prices}=readSeries(JSON.parse(new TextDecoder().decode(bytes)),target,at.getTime());
  const file=path.join(dest,target+".json");
  await fs.writeFile(file,bytes,{flag:"wx"});
  const digest=await sha256(bytes);
  await fs.writeFile(file+".receipt.json",JSON.stringify({url:historyUrl(target),retrieved:at.toISOString(),sha256:digest})+"\n",{flag:"wx"});
  await fs.utimes(file,at,at);
  console.log(target,prices.size,at.toISOString(),digest);
}
