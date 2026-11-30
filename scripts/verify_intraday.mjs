import fs from "node:fs";
import {createHash} from "node:crypto";
import {mean} from "../deploy/cloudflare/prediction-core.mjs";
const reports=[];
for(const minutes of [1,15,60,240]){
  const raw=fs.readFileSync("build/prediction-input/wallex-"+minutes+".json");
  const receipt=JSON.parse(fs.readFileSync("evidence/prediction-wallex-"+minutes+".json","utf8").replace(/^\uFEFF/,""));
  if(createHash("sha256").update(raw).digest("hex")!==receipt.sha256.toLowerCase())throw Error("capture_hash_mismatch");
  const b=JSON.parse(raw),step=minutes*60,cut=Date.parse(receipt.received)/1000;
  const source=new URL(receipt.url);
  const start=Number(source.searchParams.get("from")),end=Number(source.searchParams.get("to"));
  const result={minutes,count:b.t?.length??0,source:receipt.url};
  reports.push(result);
  if(b.s!=="ok"){result.status=b.s;continue;}
  if(["o","c","h","l","v"].some(k=>b[k]?.length!==b.t.length))throw Error("invalid_ohlcv");
  const offGrid=b.t.filter(t=>t%step!==0).length;
  result.off_grid=offGrid;
  if(offGrid){result.status="quarantined_resolution_mismatch";continue;}
  const bars=new Map();
  for(let i=0;i<b.t.length;i++){
    const t=b.t[i], c=Number(b.c[i]), open=Number(b.o[i]), low=Number(b.l[i]), high=Number(b.h[i]);
    if(i && t<=b.t[i-1])throw Error("unordered");
    if(t<start || t+step>Math.min(cut,end) || !Number.isFinite(c) || c<=0 || !(b.v[i]>0) ||
      ![open,low,high].every(x=>Number.isFinite(x) && x>0) || c<low || c>high || open<low || open>high)continue;
    bars.set(t,c);
  }
  result.verified_positive_volume_bars=bars.size;
  const models=[];
  for(const h of [1,4]){
    const examples=[];
    for(const [t,close] of bars){
      const last=bars.get(t-step),actual=bars.get(t+step*h);
      if(!last || !actual || Array.from({length:h},(_,j)=>bars.has(t+step*(j+1))).includes(false))continue;
      const delta=close-last;
      examples.push({t,end:t+step*h,loss:[close,close+h*delta,close-.5*delta].map(p=>Math.abs(p-actual))});
    }
    if(examples.length<25){models.push({steps:h,status:"insufficient_cohort",n:examples.length});continue;}
    const split=examples[Math.floor(examples.length*.7)].t;
    const select=examples.filter(r=>r.end<split),hold=examples.filter(r=>r.t>=split);
    const errors=rows=>[0,1,2].map(i=>mean(rows.map(r=>r.loss[i])));
    const selection=errors(select),best=selection.indexOf(Math.min(...selection));
    models.push({steps:h,selection_n:select.length,holdout_n:hold.length,holdout_mae:errors(hold),
      selected:["persistence","linear_drift","reversion"][best],status:"retrospective_research_only"});
  }
  Object.assign(result,{models,status:"verified_grid_research_only"});
}
fs.writeFileSync("evidence/prediction-intraday-audit.json",JSON.stringify(reports,null,2)+"\n");
console.log(JSON.stringify(reports));
