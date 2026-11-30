import seed from "./shadow-seed.json" with {type:"json"};
import { mean, quantile, dayMs } from "./prediction-core.mjs";

export const shadowVersion="volatility-window-v1";
export function shadowForecast(row, outcomes) {
  const source=seed.sources[row.target];
  if(row.model!==seed.model || !source || Date.parse(source.retrieved)>Date.parse(row.issued_at)) return null;
  const live=outcomes.filter(s=>s.status==="scored" && s.model===row.model && s.target===row.target &&
    s.horizon_days===row.horizon_days && s.observed_at<=row.issued_at &&
    s.target_day<row.issued_at.slice(0,10) && Number.isFinite(s.scaled_residual))
    .sort((a,b)=>a.target_day.localeCompare(b.target_day)).slice(-250);
  const errors=[...seed.residuals[row.target][row.horizon_days],...live.map(s=>s.scaled_residual)].slice(-250).sort((a,b)=>a-b);
  const distribution=empiricalDistribution(row,errors);
  if(!distribution)return null;
  // Compare candidates on previously observed, nonoverlapping targets in this volatility regime.
  let next=-Infinity;
  const matched=live.filter(s=>{
    const day=Date.parse(s.target_day)/dayMs;
    if(s.regime!==row.regime || day<next || !s.candidate_errors || !(s.origin>0))return false;
    next=day+row.horizon_days+1;return true;
  }).slice(-48);
  let candidate=null;
  if(matched.length>=24){
    const names=Object.keys(row.candidates).filter(k=>matched.every(s=>Number.isFinite(s.candidate_errors[k])));
    const loss=k=>mean(matched.map(s=>s.candidate_errors[k]/s.origin));
    candidate=names.sort((a,b)=>loss(a)-loss(b))[0]??null;
  }
  return {version:shadowVersion,issued_at:row.issued_at,seed_sha256:source.sha256,live_n:live.length,
    n:errors.length,...distribution,
    candidate,candidate_point:candidate?row.candidates[candidate]:null,regime_sample:matched.length};
}

export function empiricalDistribution(row,errors) {
  const scale=Math.max(.001,row.features.volatility);
  const level=p=>row.point*Math.exp(quantile(errors,p)*scale);
  const ensemble=Array.from({length:31},(_,i)=>level((i+.5)/31));
  if(!ensemble.every(v=>Number.isFinite(v)&&v>0))return null;
  const bounds=Object.fromEntries([50,80,95].map(n=>[n,[level((100-n)/200),level((100+n)/200)]]));
  if(!Object.values(bounds).flat().every(v=>Number.isFinite(v)&&v>0))return null;
  return {intervals:bounds,ensemble,probability_up:errors.filter(e=>row.point*Math.exp(e*scale)>row.features.level).length/errors.length};
}

export function scoreShadow(shadow, actual, origin) {
  if(!shadow || !(actual>0) || !(origin>0))return null;
  const ensemble=shadow.ensemble, n=ensemble.length;
  const spread=ensemble.reduce((v,x,i)=>v+(2*i-n+1)*x,0)/(n*n);
  const pin=(q,p)=>(actual-q)*(actual>=q?p:p-1);
  return {version:shadow.version,crps:mean(ensemble.map(v=>Math.abs(v-actual)))-spread,
    brier:(shadow.probability_up-Number(actual>origin))**2,
    candidate_error:shadow.candidate?Math.abs(shadow.candidate_point-actual):null,
    intervals:Object.fromEntries(Object.entries(shadow.intervals).map(([l,[lo,hi]])=>{
      const p=(100-Number(l))/200;
      return [l,{covered:actual>=lo && actual<=hi,pinball:(pin(lo,p)+pin(hi,1-p))/2}];
    }))};
}
