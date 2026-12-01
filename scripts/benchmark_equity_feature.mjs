import { mkdir, writeFile } from "node:fs/promises";
import { dayKey, dayLabel, features, mean } from "../deploy/cloudflare/prediction-core.mjs";
import { getPriceHistory } from "../deploy/cloudflare/prediction-service.mjs";

const dataset = "Farmaanaa/iran_tedpix_stock_index_daily";
const api = new URL("https://datasets-server.huggingface.co/rows");
const request = async (offset,length) => {
  const url = new URL(api);
  url.search = new URLSearchParams({dataset,config:"mart",split:"train",offset,length});
  const response = await fetch(url,{signal:AbortSignal.timeout(9000)});
  if (!response.ok) throw Error("stock_archive_http_" + response.status);
  const body = await response.json();
  return body.rows.map(item => [dayKey(item.row.date_greg), Number(item.row.close)]);
};
const sizeResponse = await fetch("https://datasets-server.huggingface.co/size?dataset="+dataset,{signal:AbortSignal.timeout(9000)});
if (!sizeResponse.ok) throw Error("stock_archive_size");
const size = (await sizeResponse.json()).size.splits.find(item => item.config==="mart" && item.split==="train").num_rows;
const take = 1600;
const offsets = Array.from({length:take/100},(_,i)=>Math.max(0,size-take)+100*i).filter(i=>i<size);
const equity = [];
for(let i=0;i<offsets.length;i+=4) {
  equity.push(...(await Promise.all(offsets.slice(i,i+4).map(offset=>request(offset,Math.min(100,size-offset))))).flat());
}
if (!equity.every(([day,value],i)=>Number.isInteger(day)&&value>0&&(!i||day>equity[i-1][0]))) throw Error("stock_archive_invalid");
const { series:{ prices,generated }, digest } = await getPriceHistory("usd");
const equityAt = day => {
  const row = equity.findLast(([date])=>date<=day);
  return row && day-row[0]<=5 ? row[1] : null;
};
const candidates = [...prices.keys()].filter(day=>day>=equity[0][0]+35 && day<=equity.at(-1)[0]).flatMap(day=>{
  const f = features(prices,day);
  const current = equityAt(day);
  const before = equityAt(day-7);
  return f && current && before ? [{day, f, stock:Math.log(current/before)}] : [];
});
const cutoff = candidates[Math.floor(candidates.length*.65)].day;

function fit(rows, columns) {
  const dense = rows.map(row=>columns(row));
  const center = dense[0].map((_,i)=>mean(dense.map(row=>row[i])));
  const spread = center.map((v,i)=>Math.sqrt(mean(dense.map(row=>(row[i]-v)**2)))||1);
  const predictInputs = row => [1,...columns(row).map((v,i)=>(v-center[i])/spread[i])];
  const width = center.length+1;
  const matrix = Array.from({length:width},()=>Array(width+1).fill(0));
  for(const row of rows) {
    const x = predictInputs(row);
    for(let i=0;i<width;i++) {
      for(let j=0;j<width;j++)matrix[i][j]+=x[i]*x[j];
      matrix[i][width]+=x[i]*row.y;
    }
  }
  for(let i=1;i<width;i++) matrix[i][i]+=1;
  for(let i=0;i<width;i++) {
    const pivot=matrix[i][i];
    for(let j=i;j<=width;j++)matrix[i][j]/=pivot;
    for(let k=0;k<width;k++) {
      if(k===i)continue;
      const scale=matrix[k][i];
      for(let j=i;j<=width;j++)matrix[k][j]-=scale*matrix[i][j];
    }
  }
  return row=>predictInputs(row).reduce((total,x,i)=>total+x*matrix[i][width],0);
}

const results = [1,7,30].map(horizon=>{
  const lead = horizon + 1;
  const rows = candidates.filter(row=>prices.has(row.day+lead)&&row.day+lead<=equity.at(-1)[0]).map(row=>({
    ...row,end:row.day+lead, actual:prices.get(row.day+lead), y:Math.log(prices.get(row.day+lead)/row.f.level),
  }));
  const train=rows.filter(row=>row.end<cutoff);
  let next=cutoff;
  const holdout=rows.filter(row=>{if(row.day<next)return false;next=row.end;return true;});
  const own=row=>[row.f.momentum,row.f.last,row.f.volatility];
  const baseline=fit(train,own), augmented=fit(train,row=>[...own(row),row.stock]);
  const mae=make=>mean(holdout.map(row=>Math.abs(row.actual-row.f.level*Math.exp(make(row)))));
  return {horizon,training_n:train.length,holdout_n:holdout.length,persistence_mae:mae(()=>0),own_mae:mae(baseline),with_stock_mae:mae(augmented)};
});
const receipt={dataset,dataset_config:"mart/train",stock_first:dayLabel(equity[0][0]),stock_last:dayLabel(equity.at(-1)[0]),stock_n:equity.length,
  source_vintage:"latest-only",usd_generated:generated,usd_sha256:digest,cutoff:dayLabel(cutoff),results};
await mkdir("build/market-sources",{recursive:true});
await writeFile("build/market-sources/equity-feature-backtest.json",JSON.stringify(receipt,null,2)+"\n");
console.log(JSON.stringify(receipt,null,2));
