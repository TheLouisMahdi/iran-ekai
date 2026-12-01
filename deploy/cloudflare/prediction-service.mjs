import { barrierHorizons, barrierOffsets, barrierVersion, dailyPeakRatio, exceedanceProbability, historicalPeaks } from "./barrier-model.mjs";
import barrierValidation from "./barrier-validation.json" with {type:"json"};
import { rollingDirection } from "./direction-model.mjs";
import directionValidation from "./direction-validation.json" with {type:"json"};
import { shadowForecast, scoreShadow, shadowVersion } from "./prediction-shadow.mjs";
import { reviewPerformance } from "./prediction-monitor.mjs";
import { eventContext } from "./prediction-context.mjs";
import models from "./prediction-models.json" with {type:"json"};
import { dayMs, dayLabel, targets, horizons, readSeries, features, infer, historyUrl } from "./prediction-core.mjs";
import { download, sha256, failureCode } from "./retrieval.mjs";

function directionEstimate(prices, origin, horizon, target) {
  const validation = directionValidation.results[target][horizon];
  const up = validation?.accepted && directionValidation.source_model === models.version
    ? rollingDirection(prices, origin, horizon) : null;
  return up === null ? null : { version:directionValidation.version, up,
    event:"target_utc_daily_average_above_origin_daily_average", validation };
}

function barrierDistribution(prices, origin, horizon, target) {
  if (!barrierValidation.results[target]?.[horizon]?.some(row => row.accepted) ||
      barrierValidation.source_model !== models.version) return null;
  const ratios = historicalPeaks(prices, origin, horizon);
  return ratios.length >= 50 ? { version:barrierVersion, ratios } : null;
}

export async function getPriceHistory(target) {
  const bytes = await download(historyUrl(target), 1_000_000, 12_000, /^application\/json\b/i);
  const received = Date.now();
  const digest = await sha256(bytes);
  const body = JSON.parse(new TextDecoder().decode(bytes));
  return { received, digest, series:readSeries(body, target, received) };
}

async function refreshIssueProbabilities(storage, target, prior, now) {
  const { received, digest, series } = await getPriceHistory(target);
  const origin = Date.parse(prior.day) / dayMs - 1;
  if (Date.parse(series.generated) < Date.parse(prior.day) || dayLabel(Math.floor(received / dayMs)) !== prior.day) {
    throw Error("stale_vintage");
  }
  await storage.transaction(async tx => {
    const records = await tx.list({ prefix:"issue:" + prior.day + ":" + target + ":" });
    for (const row of records.values()) {
      if (row.model !== models.version ||
          Date.parse(row.target_day) <= received || series.prices.get(origin) !== row.features.level) continue;
      const issued_at = new Date(received).toISOString();
      const evidence = { ...row.evidence, sha256:digest, generated:series.generated, retrieved_at:issued_at };
      const directionKey = "direction:" + row.id;
      if (!Object.hasOwn(row, "direction_probability") && !await tx.get(directionKey)) {
        const estimate = directionEstimate(series.prices, origin, row.horizon_days, target);
        if (estimate) await tx.put(directionKey, { ...estimate, issued_at, evidence });
      }
      const barrierKey = "barrier:" + row.id;
      if (barrierHorizons.includes(row.horizon_days) && !Object.hasOwn(row, "barrier_distribution") && !await tx.get(barrierKey)) {
        const distribution = barrierDistribution(series.prices, origin, row.horizon_days, target);
        await tx.put(barrierKey, { distribution, issued_at, evidence });
      }
    }
  });
  prior.direction_checked_at = now;
  prior.direction_version = directionValidation.version;
  prior.barrier_version = barrierVersion;
}

export function issueRecords(target, body, receivedMs, issuedMs, digest) {
  return issueFromSeries(target, readSeries(body,target,receivedMs), receivedMs, issuedMs, digest);
}

function issueFromSeries(target, {prices,generated}, receivedMs, issuedMs, digest) {
  const day = Math.floor(issuedMs/dayMs);
  const origin=day-1;
  if (Math.floor(receivedMs/dayMs)!==day || issuedMs<receivedMs || Date.parse(generated)<day*dayMs ||
      receivedMs<Date.parse(models.sources[target].retrieved)) throw Error("stale_vintage");
  const f=features(prices,origin);
  if (!f) throw Error("insufficient_contiguous_history");
  const evidence={url:historyUrl(target),generated,retrieved_at:new Date(receivedMs).toISOString(),sha256:digest,
    origin_day:dayLabel(origin),market_status:"indicative", unit:target==="gold-18k"?"toman/gram": "toman/"+target.toUpperCase()};
  const eventIds=eventContext(target,receivedMs).map(e=>e.id);
  const rows=horizons.map(h=>{
    const fit=models.models[target][h];
    const forecast=infer(f,h,fit);
    const direction_probability=directionEstimate(prices,origin,h,target);
    return {id:[dayLabel(day),target,h,models.version].join(":"),target,horizon_days:h,target_day:dayLabel(day+h),
      issued_at:new Date(issuedMs).toISOString(),cutoff:evidence.retrieved_at,model:models.version,feature_version:models.feature_version,
      event_ids:eventIds,evidence,features:f,...forecast,direction_probability,
      barrier_distribution:barrierDistribution(prices,origin,h,target),performance:fit.performance,interval_status:"retrospective_empirical_uncalibrated",
      validity:"experimental", invalidation:["source_method_change","trading_status_change","distribution_shift"]};
  });
  return {rows,prices,evidence};
}

export async function updatePredictions(storage,target) {
  if (!targets.includes(target)) return Response.json({error:"unknown_target"},{status:400});
  const now=Date.now();
  const key="prediction-status:"+target;
  const prior=await storage.get(key);
  if(prior?.status==="issued" && prior.day===dayLabel(Math.floor(now/dayMs))){
    // Add a separately timed challenger to still-open issues from a previous release.
    if(prior.shadow_version!==shadowVersion) await storage.transaction(async tx=>{
      const existing=await tx.list({prefix:"issue:"+prior.day+":"+target+":"});
      for(const row of existing.values()){
        if(row.shadow || Date.parse(row.target_day)<=now || row.model!==models.version || await tx.get("shadow:"+row.id))continue;
        const past=await tx.list({prefix:"evaluation:"+target+":"+row.horizon_days+":",reverse:true,limit:250});
        const shadow=shadowForecast({...row,issued_at:new Date(now).toISOString()},[...past.values()]);
        if(shadow)await tx.put("shadow:"+row.id,shadow);
      }
      prior.shadow_version=shadowVersion;
      await tx.put(key,prior);
    });
    if ((prior.direction_version !== directionValidation.version || prior.barrier_version !== barrierVersion) && now - (prior.direction_checked_at ?? 0) >= 600_000) {
      try { await refreshIssueProbabilities(storage, target, prior, now); }
      catch { prior.direction_checked_at = now; }
      await storage.put(key, prior);
    }
    const newlyKnown=eventContext(target,now).filter(e=>Date.parse(e.known_at)>prior.at);
    if(newlyKnown.length) await storage.transaction(async tx=>{
      for(const event of newlyKnown){
        const revisionKey="revision:"+prior.day+":"+target+":"+event.id;
        if(!await tx.get(revisionKey)) await tx.put(revisionKey,{target,origin_day:prior.day,event,
          recorded_at:new Date(now).toISOString(),revision:"interpretation_only",numerical_effect:null,
          reason:"No validated event impact coefficient",issue_ids:horizons.map(h=>[prior.day,target,h,models.version].join(":"))});
      }
    });
  }
  if (prior?.day===dayLabel(Math.floor(now/dayMs)) && prior.status==="issued" || prior && now-prior.at<600000) return Response.json(prior);
  let state;
  try {
    const { received, digest, series } = await getPriceHistory(target);
    const {prices,generated}=series;
    // Score due issues separately, even if the latest feature window has gaps.
    await storage.transaction(async tx=>{
      const [pending, retries]=await Promise.all([
        tx.list({prefix:"pending:"+target+":",limit:250}),
        tx.list({prefix:"retry:"+target+":",limit:200})
      ]);
      for (const [index,record] of [...pending,...retries]) {
        if (Date.parse(record.target_day)>=Math.floor(Date.parse(generated)/dayMs)*dayMs) continue;
        const actual=prices.get(Date.parse(record.target_day)/dayMs);
        const retry=index.startsWith("retry:");
        if(retry && actual===undefined) {
          if(received-Date.parse(record.target_day)>30*dayMs) await tx.delete(index);
          continue;
        }
        const direction = record.direction_probability ?? await tx.get("direction:" + record.id);
        const barrier = record.barrier_distribution ?? (await tx.get("barrier:" + record.id))?.distribution;
        const peak = barrier ? dailyPeakRatio(prices, Date.parse(record.evidence.origin_day) / dayMs, record.horizon_days) : null;
        const barrier_scores = peak === null ? null : Object.fromEntries(barrierOffsets
          .filter(offset => barrierValidation.results[target]?.[record.horizon_days]?.some(row => row.offset === offset && row.accepted))
          .map(offset => [offset, (exceedanceProbability(barrier.ratios, 1 + offset) - Number(peak > 1 + offset)) ** 2]));
        const score={id:record.id, target, target_day:record.target_day,point:record.point,model:record.model,
          origin:record.features.level, issued_at:record.issued_at, horizon_days:record.horizon_days, regime:record.regime,
          observed_at:new Date(received).toISOString(),sha256:digest,
          candidate_errors:actual===undefined?null:Object.fromEntries(Object.entries(record.candidates).map(([k,p])=>[k,Math.abs(p-actual)])),
          covered80:actual===undefined?null:actual>=record.intervals[80][0] && actual<=record.intervals[80][1],
          scaled_residual:actual===undefined?null:Math.log(actual/record.point)/Math.max(.001,record.features.volatility),
          direction_brier:actual!==undefined && direction ?
            (direction.up-Number(actual>record.features.level))**2 : null,
          barrier_scores,
          shadow_score:actual===undefined?null:scoreShadow(record.shadow??await tx.get("shadow:"+record.id),actual,record.features.level),
          actual:actual??null,status:actual===undefined?"missing_observation":"scored",
          error:actual===undefined?null:record.point-actual};
        const receipt=(retry?"backfill:":"score:")+record.id;
        if (!await tx.get(receipt)) {
          await tx.put(receipt,score);
          if(actual!==undefined) await tx.put("evaluation:"+target+":"+record.horizon_days+":"+record.target_day+":"+record.model,score);
          else await tx.put("retry:"+target+":"+record.target_day+":"+record.id,record);
        }
        await tx.delete(index);
      }
    });
    const issued=Date.now();
    const {rows}=issueFromSeries(target,series,received,issued,digest);
    state={target,day:dayLabel(Math.floor(issued/dayMs)),status:"issued",at:issued,shadow_version:shadowVersion,direction_version:directionValidation.version,barrier_version:barrierVersion};
    await storage.transaction(async tx=>{
      for(const row of rows) {
        if(await tx.get("issue:"+row.id)) continue;
        const past=await tx.list({prefix:"evaluation:"+target+":"+row.horizon_days+":",reverse:true,limit:250});
        row.shadow=shadowForecast(row,[...past.values()]);
        await tx.put("issue:"+row.id,row);
        await tx.put("pending:"+target+":"+row.target_day+":"+row.id,row);
      }
      if(new Date(issued).getUTCDate()===1){
        for(const h of horizons){
          const reviewKey="review:"+state.day+":"+target+":"+h;
          if(await tx.get(reviewKey))continue;
          const past=await tx.list({prefix:"evaluation:"+target+":"+h+":",reverse:true,limit:400});
          await tx.put(reviewKey,{target,horizon_days:h,at:issued,model:models.version,...reviewPerformance([...past.values()],h,models.version)});
        }
      }
      await tx.put(key,state);
    });
  } catch(error) {
    state={target,day:dayLabel(Math.floor(now/dayMs)),status:"unavailable",reason:failureCode(error),at:now};
    await storage.put(key,state);
  }
  return Response.json(state);
}

export async function predictionLedger(storage) {
  const [issues,scores,status,revisions,reviews,backfills]=await Promise.all(["issue:","score:","prediction-status:","revision:","review:","backfill:"].map(prefix=>
    storage.list({prefix,reverse:true,limit:60})));
  return {version:models.version,as_of:new Date().toISOString(),issues:[...issues.values()],scores:[...new Map([...scores.values(),...backfills.values()].map(s=>[s.id,s])).values()].sort((a,b)=>b.observed_at.localeCompare(a.observed_at)).slice(0,60),status:[...status.values()],revisions:[...revisions.values()],reviews:[...reviews.values()]};
}

export function selectPrediction(book,target,horizon) {
  const day=new Date().toISOString().slice(0,10);
  const row=book.issues?.find(r=>r.target===target && r.horizon_days===horizon && r.issued_at.slice(0,10)===day && r.model===models.version);
  if(!row) return {status:"unavailable",reason:horizons.includes(horizon)?"no_fresh_issue":"unsupported_horizon"};
  return compactPrediction(row);
}

export function compactPrediction(row) {
  if (!row?.evidence) return {status:"unavailable",reason:row?.reason??"no_fresh_issue"};
  return {status:"experimental",id:row.id,target:row.target,horizon_days:row.horizon_days,target_day:row.target_day,point:row.point,
    reference:row.features?.level,direction_probability:row.direction_probability??null,evidence:row.evidence,model:row.model,regime:row.regime,intervals:row.intervals,interval_status:row.interval_status,
    historical_coverage:row.performance.coverage,holdout_n:row.performance.n,baseline_mae:row.performance.mae.persistence,model_mae:row.performance.mae.ensemble};
}
