import assert from "node:assert/strict";
import test from "node:test";
import { eventContext, referenceValuation } from "./prediction-context.mjs";
import { conditionalPurchasingPower, dayMs, dayLabel } from "./prediction-core.mjs";
import { forecastQuery, lookupIssue } from "./prediction-query.mjs";
import { updatePredictions } from "./prediction-service.mjs";
import { runAgent } from "./agent.mjs";
import models from "./prediction-models.json" with {type:"json"};

test("event evidence requires explicit verification and an elapsed announcement",()=>{
  const source={url:"https://example.org/report",observed_at:"2026-01-01"};
  const row={variables:["USD_IR"],supporting:[source],announced_date:"2025-12-31",verification:"unverified"};
  assert.deepEqual(eventContext("usd",Date.parse("2026-02-01"),[row]),[]);
  assert.deepEqual(eventContext("usd",Date.parse("2026-02-01"),[{...row,verification:"official_day_verified",announced_date:"?"}]),[]);
});
test("overflowing valuations and purchasing power abstain",()=>{
  const stamp="2026-12-01T00:30:00Z";
  const usd={value:1e300,source:"nerkhara",kind:"indicative",unit:"IRT",stale:false,publisher_updated_at:stamp};
  for(const price of ["Infinity","1e300"]) assert.equal(referenceValuation(usd,{time:stamp,bid:"1",ask:"1",price},Date.parse(stamp)).status,"unavailable");
  assert.throws(()=>conditionalPurchasingPower(1e308,[-99],2));
});
test("issue date and knowledge cutoff are independent and validated",async()=>{
  const at=Date.parse("2028-03-07T10:00:00Z");
  const p=new URLSearchParams({target:"usd",horizon:"24h",issued_on:"2028-03-01"});
  assert.equal(forecastQuery(p,at).day,"2028-03-01");
  p.set("cutoff","2028-02-30T00:00:00Z"); assert.throws(()=>forecastQuery(p,at));
  p.delete("cutoff");p.set("issued_on","2028-03-08");assert.throws(()=>forecastQuery(p,at));
});
test("late observations retain the first missing receipt and become visible only after retrieval",async t=>{
  const start=Math.ceil(Math.max(...Object.values(models.sources).map(s=>Date.parse(s.retrieved)))/dayMs)+1;
  let day=start;
  t.mock.method(Date,"now",()=>day*dayMs+7200000);
  t.mock.method(globalThis,"fetch",async()=>{
    const points=Array.from({length:105},(_,i)=>[dayLabel(day+i-104),1000+i]);
    if(day===start+2) points.splice(-2,1);
    return Response.json({id:"usd",api:"nerkhara/v1",documentation:"https://nerkhara.com/en/api/",unit:"toman",point:"mean per UTC day",
      generated_utc:dayLabel(day)+"T01:00:00Z",points,first:points[0][0],last:points.at(-1)[0]});
  });
  const map=new Map();
  const storage={get:k=>map.get(k),put:(k,v)=>map.set(k,structuredClone(v)),delete:k=>map.delete(k),
    list:({prefix,limit})=>new Map([...map].filter(([k])=>k.startsWith(prefix)).slice(0,limit??Infinity)),transaction:f=>f(storage)};
  await updatePredictions(storage,"usd");day+=2;await updatePredictions(storage,"usd");
  const missingAt=Date.now();day++;await updatePredictions(storage,"usd");
  const params=new URLSearchParams({target:"usd",horizon:"24h",issued_on:dayLabel(start)});
  const lookup=at=>lookupIssue(storage,forecastQuery(params,at));
  assert.equal((await lookup(missingAt)).outcome?.status,"missing_observation");
  assert.equal((await lookup(Date.now())).outcome?.status,"scored");
  assert.equal([...map.keys()].filter(k=>k.startsWith("backfill:")).length,1);
});
test("a numerical prediction with no model receipt is withheld in Persian",async()=>{
  const r=await runAgent({inference:{model:"offline-test",complete:async()=>({content:"احتمال افزایش دلار فردا ۹۸ درصد است."})},
    sources:{},question:"قیمت دلار فردا چقدر است؟",lang:"fa"});
  assert.doesNotMatch(r.answer,/۹۸/);
  assert.equal(r.status,"unverified");
});
