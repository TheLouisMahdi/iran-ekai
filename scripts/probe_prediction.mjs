import fs from "node:fs";
import {performance} from "node:perf_hooks";
import {targets,historyUrl} from "../deploy/cloudflare/prediction-core.mjs";
import {issueRecords} from "../deploy/cloudflare/prediction-service.mjs";
import {parseDomestic,marketView} from "../deploy/cloudflare/market-quotes.mjs";
import {referenceValuation} from "../deploy/cloudflare/prediction-context.mjs";
import {download,sha256,failureCode} from "../deploy/cloudflare/retrieval.mjs";

const load=async url=>{
  const bytes=await download(url,1000000,15000,/^application\/json\b/i);
  return {body:JSON.parse(new TextDecoder().decode(bytes)),digest:await sha256(bytes),at:Date.now()};
};
const batchStart=performance.now();
const batch=await Promise.all(targets.map(async target=>{
  const start=performance.now();
  try{
    const {body,digest,at}=await load(historyUrl(target));
    const {rows}=issueRecords(target,body,at,Date.now(),digest);
    return {target,elapsed_ms:performance.now()-start,calculated:rows.length,digest};
  }catch(e){return {target,reason:failureCode(e),elapsed_ms:performance.now()-start};}
}));
const elapsed=performance.now()-batchStart;
const paths=["https://nerkhara.com/api/v1/latest.json","https://api.exchange.coinbase.com/products/USDT-USD/ticker"];
let reference;
try{
  const [domestic,international]=await Promise.all(paths.map(load));
  const quotes=parseDomestic(domestic.body,domestic.at);
  reference=referenceValuation(marketView({quotes,providers:{}}).quotes.usd,international.body,Date.now());
  reference.source_hashes=[domestic.digest,international.digest];
}catch(e){reference={status:"unavailable",reason:failureCode(e)};}
const receipt={measured:new Date().toISOString(),transport:"Single local Node process; live upstream download, validation and inference, no issue committed",
  batch_elapsed_ms:elapsed,batch,valuation_sources:paths,reference};
fs.writeFileSync(process.argv[2]??"evidence/prediction-live-probe.json",JSON.stringify(receipt,null,2)+"\n");
console.log(JSON.stringify(receipt));
