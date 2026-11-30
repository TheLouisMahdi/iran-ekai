import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import frozen from "../deploy/cloudflare/prediction-models.json" with {type:"json"};
import { performance } from "node:perf_hooks";
import { targets, horizons, readSeries, features, candidateReturns, infer, dayLabel, mean, quantile, featureVersion, historyUrl } from "../deploy/cloudflare/prediction-core.mjs";

const input = process.argv[2] ?? "build/prediction-input";
const output = process.argv[3] ?? "deploy/cloudflare/prediction-models.json";
const start = performance.now();
const cpu = process.cpuUsage();
const artifact = { version: "", feature_version: featureVersion, sources: {}, models: {} };
const results = [];
const sorted = values => [...values].sort((a,b) => a-b);

// Least squares for direct log returns, with a small fixed penalty on slope terms.
function ridge(rows) {
  const matrix = Array.from({ length: 4 }, () => Array(5).fill(0));
  for (const { f, y } of rows) {
    const x = [1, f.momentum, f.last, f.volatility];
    for (let i=0;i<4;i++) {
      for (let j=0;j<4;j++) matrix[i][j] += x[i]*x[j];
      matrix[i][4] += x[i]*y;
    }
  }
  for (let i=1;i<4;i++) matrix[i][i] += 0.1;
  for (let i=0;i<4;i++) {
    const pivot = matrix[i][i];
    for (let j=i;j<5;j++) matrix[i][j] /= pivot;
    for (let k=0;k<4;k++) if (k!==i) {
      const multiplier=matrix[k][i];
      for (let j=i;j<5;j++) matrix[k][j] -= multiplier*matrix[i][j];
    }
  }
  return matrix.map(row => row[4]);
}

function weights(rows,h,fit) {
  if (rows.length < 50) return { persistence: 1 };
  const losses = {};
  for (const {f,y} of rows) for (const [id,r] of Object.entries(candidateReturns(f,h,fit))) {
    losses[id] = (losses[id] ?? 0) + Math.abs(r-y);
  }
  const best = Object.entries(losses).sort((a,b)=>a[1]-b[1]).slice(0,2);
  if (best[0][1] >= 0.99*losses.persistence) return { persistence: 1 };
  const sum = best.reduce((s,[,loss]) => s+1/Math.max(loss,1e-12),0);
  return Object.fromEntries(best.map(([id,loss])=>[id,1/Math.max(loss,1e-12)/sum]));
}
function center(row,h,fit) {
  const pred = candidateReturns(row.f,h,fit);
  const regime = row.f.volatility > fit.volatilityCut ? "higher" : "lower";
  return Object.entries(fit.weights[regime]).reduce((s,[id,w])=>s+w*pred[id],0);
}
const timings = [];
for (const target of targets) {
  const file = path.join(input,target+".json");
  const raw = fs.readFileSync(file);
  const digest=createHash("sha256").update(raw).digest("hex");
  const receipt=fs.existsSync(file+".receipt.json") ? JSON.parse(fs.readFileSync(file+".receipt.json")) : frozen.sources[target];
  const cutoff=Date.parse(receipt?.retrieved);
  if(receipt?.sha256!==digest || receipt?.url!==historyUrl(target) || !Number.isFinite(cutoff))throw Error("missing_verified_capture_receipt");
  const { prices,generated } = readSeries(JSON.parse(raw),target,cutoff);
  artifact.sources[target] = { url:historyUrl(target), generated, retrieved:new Date(cutoff).toISOString(),
    sha256:digest, observations:prices.size };
  const dates = [...prices.keys()];
  const origins = dates.map(day => ({day, f:features(prices,day)})).filter(row=>row.f);
  const split = [0.5,0.65,0.8].map(q => dates[Math.floor(q*dates.length)]);
  artifact.models[target] = {};
  for (const h of horizons) {
    const rows = origins.filter(row=>prices.has(row.day+h+1)).map(row => ({...row, end:row.day+h+1,
      actual:prices.get(row.day+h+1), y:Math.log(prices.get(row.day+h+1)/row.f.level)}));
    const [a,b,c] = split;
    const train = rows.filter(r=>r.end<a);
    const select = rows.filter(r=>r.day>=a && r.end<b);
    const calibrate = rows.filter(r=>r.day>=b && r.end<c);
    const holdout = rows.filter(r=>r.day>=c);
    if (Math.min(train.length,select.length,calibrate.length,holdout.length)<80) continue;
    const fit = { coefficients:ridge(train), volatilityCut:quantile(sorted(train.map(r=>r.f.volatility)),0.75) };
    fit.weights = Object.fromEntries(["lower","higher"].map(regime=>[regime,weights(select.filter(r=>(r.f.volatility>fit.volatilityCut)===(regime==="higher")),h,fit)]));
    const residuals = sorted(calibrate.map(r=>r.y-center(r,h,fit)));
    fit.quantiles = Object.fromEntries([2.5,10,25,50,75,90,97.5].map(q=>[q,quantile(residuals,q/100)]));
    fit.meanResidualFactor = mean(residuals.map(Math.exp));
    fit.residualGrid = Array.from({length:101},(_,i)=>quantile(residuals,i/100));
    const sample = holdout.map(r=>{
      const t = performance.now(); const p=infer(r.f,h,fit); timings.push(performance.now()-t);
      const errors = Object.fromEntries(Object.entries({...p.candidates,ensemble:p.point}).map(([k,v])=>[k,Math.abs(v-r.actual)]));
      const diff=p.point-r.actual;
      const probUp=fit.residualGrid.filter(e=>p.point*Math.exp(e)>r.f.level).length/101;
      const up=r.actual>r.f.level;
      const bounded=Math.min(.995,Math.max(.005,probUp));
      return { day:r.day, errors, diff, regime:p.regime, direction:Math.sign(p.point-r.f.level)===Math.sign(r.actual-r.f.level),
        brier:(probUp-Number(up))**2, logLoss: -Math.log(up?bounded:1-bounded),
        coverage:Object.fromEntries(Object.entries(p.intervals).map(([k,[l,u]])=>[k,r.actual>=l && r.actual<=u])) };
    });
    const mae = Object.fromEntries(Object.keys(sample[0].errors).map(id=>[id,mean(sample.map(s=>s.errors[id]))]));
    const delta = sample.map(s=>s.errors.ensemble-s.errors.persistence);
    const blocks = [];
    for(let i=0;i+h+1<=delta.length;i+=h+1) blocks.push(mean(delta.slice(i,i+h+1)));
    const blockMean=mean(blocks);
    const se=Math.sqrt(mean(blocks.map(x=>(x-blockMean)**2))/(blocks.length-1));
    const coverage=Object.fromEntries([50,80,95].map(k=>[k,mean(sample.map(s=>Number(s.coverage[k])))]));
    const scale=mean(train.map(r=>Math.abs(r.f.level-prices.get(r.day-1))));
    fit.performance={ n:sample.length,mae,rmse:Math.sqrt(mean(sample.map(s=>s.diff**2))),mase:mae.ensemble/scale,
      direction:mean(sample.map(s=>Number(s.direction))),brier:mean(sample.map(s=>s.brier)),log_loss:mean(sample.map(s=>s.logLoss)),coverage,
      approximate_block_delta_mae_95:[blockMean-1.96*se,blockMean+1.96*se],
      regimes:Object.fromEntries(["lower","higher"].map(k=>{const sub=sample.filter(s=>s.regime===k);return [k,{n:sub.length,mae:sub.length?mean(sub.map(s=>s.errors.ensemble)):null}]})) };
    artifact.models[target][h]=fit;
    results.push({target,h,split:split.map(dayLabel),training:train.length,selection:select.length,calibration:calibrate.length,...fit.performance});
  }
}
artifact.version="daily-v1-"+createHash("sha256").update(JSON.stringify(artifact)).digest("hex").slice(0,12);
fs.writeFileSync(output,JSON.stringify(artifact)+"\n");
const sortedTimes=sorted(timings);
const metrics={version:artifact.version,results,inference_ms:[.5,.95,.99].map(q=>quantile(sortedTimes,q)),
  calls:timings.length,elapsed_ms:performance.now()-start,cpu:process.cpuUsage(cpu),max_rss_kib:process.resourceUsage().maxRSS,artifact_bytes:fs.statSync(output).size};
fs.writeFileSync("evidence/prediction-benchmark.json",JSON.stringify(metrics,null,2)+"\n");
console.table(results.map(r=>({target:r.target,h:r.h,n:r.n,relative_mae:(r.mae.ensemble/r.mae.persistence).toFixed(3),coverage80:r.coverage[80].toFixed(3)})));
