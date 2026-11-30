import { lookupIssue } from "./prediction-query.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { features, dayLabel, dayMs, readSeries, conditionalPurchasingPower } from "./prediction-core.mjs";
import { issueRecords, selectPrediction, updatePredictions, predictionLedger } from "./prediction-service.mjs";
import { createTools } from "./agent-tools.mjs";
import models from "./prediction-models.json" with {type:"json"};

const origin=Math.ceil(Math.max(...Object.values(models.sources).map(s=>Date.parse(s.retrieved)))/dayMs)+1;
function feed(day) {
  const points=Array.from({length:102},(_,i)=>[dayLabel(day+i-101),12000+(day+i)%149]);
  return {id:"usd",api:"nerkhara/v1",documentation:"https://nerkhara.com/en/api/",unit:"toman",point:"mean per UTC day",
    generated_utc:dayLabel(day)+"T01:00:00Z",points,first:points[0][0],last:points.at(-1)[0]};
}
test("daily issues exclude partial observations and require contiguous dated features",()=>{
  const cut=origin*dayMs+7200000;
  const body=feed(origin);
  const make=()=>issueRecords("usd",body,cut,cut,"digest").rows;
  const first=make();
  body.points.at(-1)[1]*=100;
  assert.deepEqual(make(),first);
  assert.ok(first.every(r=>Date.parse(r.target_day)>Date.parse(r.issued_at) && r.point>0 && r.intervals[95][0]<r.intervals[95][1]));
  body.points.splice(-12,1);
  assert.throws(make,/insufficient_contiguous_history/);
  assert.throws(()=>readSeries(body,"usd",cut-dayMs),/invalid_history/);
  assert.equal(features(new Map(),origin),null);
});
test("stale, duplicate and invalid-unit responses abstain",()=>{
  const cut=origin*dayMs+7200000;
  const body=feed(origin);
  assert.throws(()=>issueRecords("usd",body,cut+dayMs,cut+dayMs,"digest"),/stale_vintage/);
  assert.throws(()=>readSeries({...body,unit:"rial"},"usd",cut),/invalid_history/);
  body.points.splice(3,0,body.points[3]);
  assert.throws(()=>readSeries(body,"usd",cut),/invalid_observation/);
});
test("ledger retries preserve issues and append observed outcomes on subsequent complete days",async t=>{
  let day=origin;
  t.mock.method(Date,"now",()=>day*dayMs+7200000);
  t.mock.method(globalThis,"fetch",async()=>Response.json(feed(day)));
  const map=new Map();
  const storage={get:k=>map.get(k),put:(k,v)=>map.set(k,structuredClone(v)),delete:k=>map.delete(k),
    list:({prefix,limit})=>new Map([...map].filter(([k])=>k.startsWith(prefix)).slice(0,limit)),transaction:fn=>fn(storage)};
  const update=async()=> (await updatePredictions(storage,"usd")).json();
  assert.equal((await update()).status,"issued");
  const initial=(await predictionLedger(storage)).issues;
  assert.equal(initial.length,5);
  await update();assert.deepEqual((await predictionLedger(storage)).issues,initial);
  day+=2;await update();
  const next=await predictionLedger(storage);
  assert.equal(next.issues.length,10);assert.deepEqual(next.issues.slice(0,5),initial);
  assert.equal(next.scores.length,1);assert.equal(next.scores[0].status,"scored");
  assert.equal(selectPrediction(next,"usd",0).status,"unavailable");
});
test("research tools return a conditional calculation and abstain for unsupported horizons",async()=>{
  const tools=createTools({predictions:async()=>({issues:[]})},new Date());
  assert.equal((await tools.quantitative_forecast.run({target:"usdt",horizon_days:0})).data.status,"unavailable");
  assert.equal(conditionalPurchasingPower(100,[25],2)[0].purchasing_power,64);
  assert.throws(()=>conditionalPurchasingPower(100,[-100],1));
});

test("older issues receive a separately dated probability without rewriting the original", async t => {
  const time = origin * dayMs + 7200000;
  t.mock.method(Date, "now", () => time);
  const source = feed(origin);
  source.points.unshift(...Array.from({length:264}, (_, i) => [dayLabel(origin - 365 + i), 12000 + (origin - 365 + i) % 149]));
  source.first = source.points[0][0];
  t.mock.method(globalThis, "fetch", async () => Response.json(source));
  const prior = issueRecords("usd", source, time - 1, time - 1, "captured").rows.find(row => row.horizon_days === 7);
  delete prior.direction_probability;
  const day = dayLabel(origin);
  const map = new Map([["issue:" + prior.id, structuredClone(prior)],
    ["prediction-status:usd", { status:"issued", day, at:time - 1, shadow_version:"volatility-window-v1" }]]);
  const storage = { get:key => map.get(key), put:(key,value) => map.set(key,structuredClone(value)),
    list:({prefix}) => new Map([...map].filter(([key]) => key.startsWith(prefix))), transaction:fn => fn(storage) };
  await updatePredictions(storage, "usd");
  assert.deepEqual(map.get("issue:" + prior.id), prior);
  const query = { target:"usd", days:7, day, cutoff:new Date(time - 1).toISOString() };
  assert.equal((await lookupIssue(storage, query)).direction_probability, undefined);
  assert.ok((await lookupIssue(storage, { ...query, cutoff:new Date(time).toISOString() })).direction_probability.up > 0);
});
