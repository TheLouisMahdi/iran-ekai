import assert from "node:assert/strict";
import test from "node:test";
import {eventContext,referenceValuation} from "./prediction-context.mjs";
import {forecastQuery,lookupIssue,scenarioQuery} from "./prediction-query.mjs";
import {reviewPerformance} from "./prediction-monitor.mjs";
import worker from "./worker.mjs";

test("UTC cutoff and evidence receipt protect historical reconstructions",async()=>{
  const now=Date.parse("2028-04-15T00:35:00Z");
  const args=new URLSearchParams({target:"usd",horizon:"24h",cutoff:"2028-04-15T00:30:00Z"});
  const q=forecastQuery(args,now);
  const row={id:"old",issued_at:"2028-04-15T00:20:00.000Z"};
  const storage={list:()=>new Map([["older",row],["future",{id:"later",issued_at:"2028-04-15T00:31:00.000Z"}]]),
    get:()=>({observed_at:"2028-04-16T18:00:00.000Z"})};
  assert.equal((await lookupIssue(storage,q)).id,"old");
  assert.equal((await lookupIssue(storage,q)).outcome,null);
  args.set("horizon","5m");assert.equal(forecastQuery(args,now).status,"unavailable");
  args.set("cutoff","2030-01-01T00:00:00Z");assert.throws(()=>forecastQuery(args,now));
  assert.equal(eventContext("usd",Date.parse("2010-01-01")).length,0);
  assert.ok(eventContext("usd",now).every(e=>e.surprise===null&&Date.parse(e.known_at)<=now));
});
test("valuation is gated on clock alignment and always indicative",()=>{
  const now=Date.now(),stamp=new Date(now-1000).toISOString();
  const usd={source:"nerkhara",unit:"IRT",kind:"indicative",stale:false,publisher_updated_at:stamp,value:1000};
  const usdt={price:"1.001",bid:"1",ask:"1.002",time:stamp};
  assert.equal(referenceValuation(usd,usdt,now).executable,false);
  assert.equal(referenceValuation({...usd,stale:true},usdt,now).status,"unavailable");
  assert.equal(referenceValuation(usd,{...usdt,bid:"1.1"},now).status,"unavailable");
});
test("model review abstains with overlapping outcomes and detects deterioration in matured forecasts",()=>{
  const example=Array.from({length:100},(_,i)=>({model:"frozen",horizon_days:1,actual:10,origin:10,status:"scored",
    target_day:new Date(Date.UTC(2027,0,i+1)).toISOString().slice(0,10),error:i<50?1:2,
    candidate_errors:{persistence:1},covered80:true}));
  assert.equal(reviewPerformance(example.slice(0,30),1,"frozen").status,"collecting");
  assert.ok(reviewPerformance(example,1,"frozen").relative_deterioration>1);
  assert.equal(reviewPerformance(example,1,"other").mature,0);
});
test("owner query routes require Access and serve conditional assumptions",async()=>{
  const env={OWNER_ACCESS_AUDIENCE:"qa",OWNER_ACCESS_EMAIL:"q@example.invalid"};
  const ctx={access:{aud:"qa",getIdentity:async()=>({email:env.OWNER_ACCESS_EMAIL})}};
  const call=(path,identity)=>worker.fetch(new Request("https://test.invalid"+path),env,identity);
  const route="/api/macro-scenario?principal=100&rate=25&rate=0&years=2";
  assert.equal((await call(route,{})).status,403);
  assert.deepEqual((await (await call(route,ctx)).json()).scenarios.map(s=>s.purchasing_power),[64,100]);
  assert.equal((await call("/api/prediction?target=iran-cpi&horizon=30d",ctx)).status,200);
  assert.throws(()=>scenarioQuery(new URLSearchParams("rate=20")));
});
