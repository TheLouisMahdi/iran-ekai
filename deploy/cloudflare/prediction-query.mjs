import { targets,horizons,dayKey,dayLabel,conditionalPurchasingPower } from "./prediction-core.mjs";

const supported={ "24h":1,"3d":3,"7d":7,"14d":14,"30d":30 };
export const requestedHorizons=["5m","15m","1h","4h","24h","3d","7d","14d","30d","3mo","6mo","1y","2y"];
export function forecastQuery(params,now=Date.now()) {
  const target=params.get("target");
  const horizon=params.get("horizon");
  const input=params.get("cutoff");
  const cutoff=input===null?now:Date.parse(input);
  if(!target || ![...targets,"iran-cpi"].includes(target) || !requestedHorizons.includes(horizon) ||
    (input!==null && !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(input)) ||
    !Number.isFinite(cutoff)||cutoff>now)throw Error("invalid_forecast_query");
  const iso = new Date(cutoff).toISOString();
  if (input && iso.slice(0, 19) !== input.slice(0, 19)) throw Error("invalid_forecast_query");
  const day = params.get("issued_on") ?? iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(dayKey(day)) ||
      dayLabel(dayKey(day)) !== day || day > iso.slice(0, 10)) throw Error("invalid_forecast_query");
  const base={target,horizon,cutoff:iso};
  if(target==="iran-cpi")return {...base,status:"unavailable",reason:"insufficient_official_release_vintages"};
  if(!Object.hasOwn(supported,horizon))return {...base,status:"unavailable",reason:horizon.endsWith("m")||["1h","4h"].includes(horizon)?"no_verified_intraday_training_series":"conditional_scenarios_only"};
  return {...base,days:supported[horizon],day};
}
export async function lookupIssue(storage,q) {
  if(!targets.includes(q.target)||!horizons.includes(q.days)||!Number.isInteger(dayKey(q.day))||dayLabel(dayKey(q.day))!==q.day)
    throw Error("invalid_forecast_query");
  const entries=await storage.list({prefix:"issue:"+q.day+":"+q.target+":"+q.days+":"});
  const row=[...entries.values()].filter(r=>r.issued_at<=q.cutoff).sort((a,b)=>b.issued_at.localeCompare(a.issued_at))[0];
  if(!row)return {...q,status:"unavailable",reason:"no_issue_at_cutoff"};
  const correction=await storage.get("backfill:"+row.id);
  const score=correction?.observed_at<=q.cutoff ? correction : await storage.get("score:"+row.id);
  const shadow=row.shadow??await storage.get("shadow:"+row.id);
  const direction = row.direction_probability ?? await storage.get("direction:" + row.id);
  const barrier = Object.hasOwn(row, "barrier_distribution") ? null : await storage.get("barrier:" + row.id);
  return {...row,
    ...(barrier?.issued_at <= q.cutoff ? { barrier_distribution:barrier.distribution, barrier_evidence:barrier.evidence } : {}),
    ...(direction?.issued_at <= q.cutoff || row.direction_probability ? { direction_probability:direction } : {}),
    shadow:shadow?.issued_at<=q.cutoff?shadow:null,status:"experimental",outcome:score?.observed_at<=q.cutoff?score:null};
}
export function scenarioQuery(params){
  const principal=Number(params.get("principal")),years=Number(params.get("years"));
  const raw=params.getAll("rate");
  if(!raw.length||raw.some(x=>!x.trim()))throw Error("missing_assumptions");
  return {type:"conditional",unit:"toman",assumptions:"constant annual inflation, fixed nominal amount",
    scenarios:conditionalPurchasingPower(principal,raw.map(Number),years)};
}
