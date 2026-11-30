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

test("rolling challenger uses only available receipts and scores its issued distribution",async()=>{
  const {shadowForecast,scoreShadow}=await import("./prediction-shadow.mjs");
  const row={target:"usd",model:models.version,horizon_days:1,issued_at:"2030-05-02T10:00:00Z",point:150,
    regime:"lower",features:{level:150,volatility:.02},candidates:{persistence:150,drift:151}};
  const outcomes=Array.from({length:60},(_,i)=>({target:"usd",model:models.version,horizon_days:1,
    status:"scored",observed_at:"2030-04-30T00:00:00Z",target_day:dayLabel(Date.parse("2030-01-01")/dayMs+i),
    regime:"lower",origin:100,candidate_errors:{persistence:2,drift:1},scaled_residual:.25}));
  const shadow=shadowForecast(row,outcomes);
  assert.equal(shadow.candidate,"drift");assert.equal(shadow.live_n,60);
  assert.deepEqual(shadow,shadowForecast(row,[...outcomes,{...outcomes[0],observed_at:"2035-01-01T00:00:00Z"}]));
  assert.equal(shadowForecast({...row,issued_at:"2001-01-01T00:00:00Z"},[]),null);
  const actual=152, n=shadow.ensemble.length;
  const absolute=shadow.ensemble.reduce((s,x)=>s+Math.abs(x-actual),0)/n;
  const pair=shadow.ensemble.reduce((s,x)=>s+shadow.ensemble.reduce((v,y)=>v+Math.abs(x-y),0),0)/(2*n*n);
  assert.ok(Math.abs(scoreShadow(shadow,actual,150).crps-(absolute-pair))<1e-8);
});
test("research reads only an article discovered at the publisher in the current turn",async()=>{
  const {createTools}=await import("./agent-tools.mjs");
  const lead={kind:"discovery",id:"E1",url:"https://www.mehrnews.com/news/7654321/story",upstream:"mehr",title:"مسکن"};
  let reads=0;
  const tools=createTools({search:true,download:async()=>{reads++;return new TextEncoder().encode('<div class="item-text"><p>A sufficiently long attributed paragraph on housing prices.</p></div>');}},new Date(),[lead]);
  await assert.rejects(tools.read_domestic_article.run({evidence_id:"E2"}));assert.equal(reads,0);
  const article=await tools.read_domestic_article.run({evidence_id:"E1"});
  assert.equal(reads,1);assert.equal(article.evidence[0].kind,"publisher_article");assert.equal(article.evidence[0].payload_sha256.length,64);
});
test("issued-tool receipt replaces made-up forecast values even with a valid citation",async()=>{
  const source={url:"https://nerkhara.com/en/api/",unit:"toman/USD",retrieved_at:"2030-01-01"};
  const row={id:"observed-id",target:"usd",horizon_days:7,target_day:"2030-01-08",point:12345,evidence:source,
    intervals:{80:[11000,13000]},performance:{coverage:{80:.62},n:100,mae:{ensemble:15,persistence:16}}};
  let round=0;
  const inference={model:"fixture",complete:async()=>round++?{content:"The point is 88888 with 99% confidence [E1]."}:
    {tool_calls:[{function:{name:"quantitative_forecast",arguments:JSON.stringify({target:"usd",horizon_days:7})}}]}};
  const r=await runAgent({inference,sources:{prediction:async()=>row},question:"Forecast USD for seven days.",lang:"en"});
  assert.equal(r.method,"tool_receipt");assert.match(r.answer,/12,345/);assert.doesNotMatch(r.answer,/88888|99%/);
  assert.equal(r.citations[0].id,"E1");
});

test("unattended receipts count distinct scheduler slots only",async()=>{
  const {recordScheduledCheck}=await import("./intelligence-archive.mjs");
  const map=new Map();
  const storage={get:k=>map.get(k),put:(k,v)=>map.set(k,v),delete:k=>map.delete(k),list:()=>map,transaction:f=>f(storage)};
  const at=Date.parse("2026-12-02T06:10:00Z");
  const state={status:"issued",day:"2026-12-02"};
  await recordScheduledCheck(storage,"usd",at,state,at+1500);
  await recordScheduledCheck(storage,"usd",at,state,at+2300);
  await recordScheduledCheck(storage,"usdt",at,state,at+2300);
  const checks=[...map.values()][0].checks;
  assert.equal(Object.keys(checks).length,1);assert.equal(checks["6-usd"].observed_at,new Date(at+1500).toISOString());
});

test("challenger recorded later cannot appear at the earlier original issue time",async()=>{
  const issued_at="2027-01-01T08:00:00.000Z";
  const shadow={issued_at:"2027-01-01T10:00:00.000Z"};
  const storage={list:()=>new Map([["issue",{id:"v1",issued_at}]]),get:k=>k==="shadow:v1"?shadow:null};
  const q={target:"usd",day:"2027-01-01",days:1,cutoff:issued_at};
  assert.equal((await lookupIssue(storage,q)).shadow,null);
  assert.deepEqual((await lookupIssue(storage,{...q,cutoff:shadow.issued_at})).shadow,shadow);
});

test("news citations cannot legitimize unrelated links or unsupported numerical claims",async()=>{
  const call={tool_calls:[{function:{name:"knowledge",arguments:JSON.stringify({topic:"cbi_remittance"})}}]};
  for(const content of ["شاهد منتشرشده [E1] https://example.org/unrelated","نرخ ۹۹۹۹ ریال است [E1]"]){
    let i=0;const inference={model:"fixture",complete:async()=>i++?{content}:call};
    await assert.rejects(runAgent({inference,sources:{},question:"سیاست ارزی را توضیح بده.",lang:"fa"}),/invalid_evidence_references|unsupported_numeric_claim/);
  }
});
