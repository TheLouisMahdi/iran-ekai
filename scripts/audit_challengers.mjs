// Retrospective exploratory follow-up. Freeze choices on selection, report every common holdout outcome.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import model from "../deploy/cloudflare/prediction-models.json" with {type:"json"};
import baseline from "../evidence/prediction-benchmark.json" with {type:"json"};
import {readSeries,dayKey,features,mean,targets,horizons} from "../deploy/cloudflare/prediction-core.mjs";
const ratios=[.1,1,10];
const output=[];
for(const target of targets){
  const bytes=fs.readFileSync(path.join(process.argv[2]??"build/prediction-input",target+".json"));
  const source=model.sources[target];
  if(createHash("sha256").update(bytes).digest("hex")!==source.sha256)throw Error("capture_hash_mismatch");
  const {prices}=readSeries(JSON.parse(bytes),target,Date.parse(source.retrieved));
  let previousDay;const states=new Map();
  const origins=[];
  for(const [day,value] of prices){
    const observation=Math.log(value), estimates={persistence:value};
    // Local-level log price, observation variance normalized to one. Accumulate process variance over gaps.
    for(const ratio of ratios){
      const prior=states.get(ratio)??{x:observation,p:1};
      const variance=prior.p+ratio*(previousDay===undefined?1:day-previousDay);
      const gain=variance/(1+variance);
      const state={x:prior.x+gain*(observation-prior.x),p:variance/(1+variance)};
      states.set(ratio,state);estimates["kalman_"+ratio]=Math.exp(state.x);
    }
    previousDay=day;
    const f=features(prices,day);if(f)origins.push({day,f,estimates});
  }
  for(const h of horizons){
    const [a,b,c]=baseline.results.find(r=>r.target===target&&r.h===h).split.map(dayKey);
    const rows=origins.filter(r=>prices.has(r.day+h+1)).map(r=>({...r,actual:prices.get(r.day+h+1),end:r.day+h+1}));
    const selection=rows.filter(r=>r.day>=a && r.end<b),holdout=rows.filter(r=>r.day>=c);
    const metrics=(samples,id)=>{
      if(!samples.length)return null;
      const errors=samples.map(r=>r.estimates[id]-r.actual);
      return {n:samples.length,mae:mean(errors.map(Math.abs)),rmse:Math.sqrt(mean(errors.map(d=>d*d)))};
    };
    const candidates=["persistence",...ratios.map(q=>"kalman_"+q)];
    const validation=Object.fromEntries(candidates.map(id=>[id,metrics(selection,id)]));
    const ranking=candidates.toSorted((x,y)=>validation[x].mae-validation[y].mae);
    const champion=ranking[0];const cut=model.models[target][h].volatilityCut;
    const differences=holdout.map(r=>Math.abs(r.estimates[champion]-r.actual)-Math.abs(r.f.level-r.actual));
    const block=[];
    for(let i=0;i+h+1<=differences.length;i+=h+1)block.push(mean(differences.slice(i,i+h+1)));
    const delta=mean(block),se=Math.sqrt(mean(block.map(x=>(x-delta)**2))/(block.length-1));
    output.push({target,h,selected:champion,selection:validation,test:Object.fromEntries(candidates.map(id=>[id,metrics(holdout,id)])),
      approximate_block_delta_mae_95:[delta-1.96*se,delta+1.96*se],
      regimes:Object.fromEntries(["lower","higher"].map(k=>{const subset=holdout.filter(r=>(r.f.volatility>cut?"higher":"lower")===k);
        return [k,{selected:metrics(subset,champion),persistence:metrics(subset,"persistence")}]}))});
  }
}
fs.writeFileSync("evidence/audit-kalman.json",JSON.stringify({classification:"Exploratory, previously inspected latest-vintage holdout. No model promotion.",results:output},null,2)+"\n");
