import { mean } from "./prediction-core.mjs";

// Use matured issues from the same horizon and model only. Overlapping targets are thinned.
export function reviewPerformance(scores,horizon,version) {
  const eligible=scores.filter(r=>r.status==="scored" && r.model===version && r.horizon_days===horizon &&
    r.actual>0 && r.origin>0 && r.candidate_errors).sort((a,b)=>a.target_day.localeCompare(b.target_day));
  let next=-Infinity;
  const independent=eligible.filter(r=>{
    const day=Date.parse(r.target_day)/86400000;
    if(day<next)return false;
    next=day+horizon+1;return true;
  });
  if(independent.length<24)return {status:"collecting",mature:eligible.length,nonoverlapping:independent.length};
  const sample=independent.slice(-48);
  const mid=Math.floor(sample.length/2);
  const scaled=r=>Math.abs(r.error)/r.origin;
  const early=mean(sample.slice(0,mid).map(scaled)),late=mean(sample.slice(mid).map(scaled));
  const losses={};
  for(const [id] of Object.entries(sample[0].candidate_errors)){
    if(sample.every(r=>Number.isFinite(r.candidate_errors[id])))losses[id]=mean(sample.map(r=>r.candidate_errors[id]/r.origin));
  }
  const ranking=Object.keys(losses).sort((a,b)=>losses[a]-losses[b]);
  return {status:"review_only",nonoverlapping:independent.length,mature:eligible.length,n:sample.length,
    early_error_fraction:early,recent_error_fraction:late,relative_deterioration:early>0?late/early:null,
    candidate_losses:losses,best_candidate:ranking[0],current_loss:mean(sample.map(scaled)),
    calibration80:mean(sample.map(r=>Number(r.covered80)))};
}
