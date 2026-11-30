// Exploratory follow-up. Chronological residual updates become available only at maturity.
import fs from "node:fs";
import { createHash } from "node:crypto";
import models from "../deploy/cloudflare/prediction-models.json" with {type:"json"};
import {readSeries, features, infer, dayKey, quantile, mean, targets, horizons} from "../deploy/cloudflare/prediction-core.mjs";
import {empiricalDistribution,scoreShadow} from "../deploy/cloudflare/prediction-shadow.mjs";
const comparisons=[];
const initial=JSON.parse(fs.readFileSync("evidence/prediction-benchmark.json"));
const rows=[];
const seed={model:models.version,sources:models.sources,residuals:{}};
const pinball=(truth,q,p)=>(truth-q)*(truth>=q?p:p-1);
for(const target of targets){
  const raw=fs.readFileSync((process.argv[2]??"build/prediction-input")+"/"+target+".json");
  const source=models.sources[target];
  if(createHash("sha256").update(raw).digest("hex")!==source.sha256) throw Error("capture_hash_mismatch");
  const {prices}=readSeries(JSON.parse(raw),target,Date.parse(source.retrieved));
  seed.residuals[target]={};
  for(const h of horizons){
    const split=initial.results.find(r=>r.target===target&&r.h===h).split;
    const calibrationStart=dayKey(split[1]),auditStart=dayKey(split[2]);
    const fit=models.models[target][h];
    const pending=[],mature=[],scored=[];
    const regimes={lower:[],higher:[]};
    for(const [day] of prices){
      if(day<calibrationStart)continue;
      while(pending.length && pending[0].due<=day){
        const previous=pending.shift();
        if(prices.has(previous.due))mature.push(Math.log(prices.get(previous.due)/previous.point)/previous.scale);
      }
      if(mature.length>250)mature.splice(0,mature.length-250);
      const f=features(prices,day);if(!f)continue;
      const point=infer(f,h,fit).point,scale=Math.max(0.001,f.volatility);
      const due=day+h+1;
      pending.push({due,point,scale});
      if(day<auditStart||mature.length<100||!prices.has(due))continue;
      const empirical=[...mature].sort((a,b)=>a-b),actual=prices.get(due),cover={},loss={};
      for(const level of [50,80,95]){
        const p=(1-level/100)/2;
        const lower=point*Math.exp(quantile(empirical,p)*scale),upper=point*Math.exp(quantile(empirical,1-p)*scale);
        cover[level]=actual>=lower && actual<=upper;
        loss[level]=(pinball(actual,lower,p)+pinball(actual,upper,1-p))/2;
      }
      if(process.argv[4]){
        const baseline=infer(f,h,fit);
        const raw=fit.residualGrid;
        const fixed={intervals:baseline.intervals,ensemble:Array.from({length:31},(_,i)=>point*Math.exp(quantile(raw,(i+.5)/31))),
          probability_up:raw.filter(v=>point*Math.exp(v)>f.level).length/raw.length};
        const challenger=empiricalDistribution({point,features:f},empirical);
        regimes[baseline.regime].push([scoreShadow(fixed,actual,f.level),scoreShadow(challenger,actual,f.level)]);
      }
      scored.push({cover,loss});
    }
    for(const [regime,sample] of Object.entries(regimes)){
      if(!sample.length)continue;
      const summarize=i=>({crps:mean(sample.map(s=>s[i].crps)),brier:mean(sample.map(s=>s[i].brier)),
        coverage80:mean(sample.map(s=>Number(s[i].intervals[80].covered))),pinball80:mean(sample.map(s=>s[i].intervals[80].pinball))});
      comparisons.push({target,h,regime,n:sample.length,fixed:summarize(0),challenger:summarize(1)});
    }
    seed.residuals[target][h]=mature.slice(-250).map(x=>Number(x.toPrecision(8)));
    const metric=key=>Object.fromEntries([50,80,95].map(l=>[l,mean(scored.map(s=>Number(s[key][l])))]));
    rows.push({target,h,n:scored.length,coverage:metric("cover"),mean_tail_pinball_toman:metric("loss")});
  }
}
fs.writeFileSync("evidence/prediction-rolling-calibration.json",JSON.stringify({classification:"exploratory prequential latest-vintage after initial holdout inspection",rows},null,2)+"\n");
if(process.argv[4])fs.writeFileSync(process.argv[4],JSON.stringify({classification:"latest-vintage holdout inspected previously; 31-member discrete CRPS; prospective confirmation pending",comparisons},null,2)+"\n");
if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(seed)+"\n");
console.table(rows.map(r=>({target:r.target,h:r.h,n:r.n,coverage80:r.coverage[80].toFixed(3)})));
