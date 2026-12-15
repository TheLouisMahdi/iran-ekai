import {test} from "node:test";
import assert from "node:assert/strict";
import {compute,identify,modelResult,readInputs} from "./economic-models.mjs";
import {runAgent} from "./agent.mjs";
import {createTools} from "./agent-tools.mjs";
import guest from "./guest-worker.mjs";

const q=[
  "اگر سود سپرده ۲۳ درصد و تورم ۴۰ درصد باشد سود واقعی چقدر است؟",
  "نرخ بهره واقعی طبق رابطه فیشر چیه؟",
  "حقوقم از ۲۰ میلیون به ۲۵ میلیون رسیده، با تورم ۴۰ درصد چقدر قدرت خرید از دست دادم؟",
  "اقساط ماهانه ۶ میلیون و درآمد ناخالص ماهانه ۳۰ میلیون تومان، نسبت بدهی به درآمد چنده؟",
  "قسط وام ۵۰ میلیون تومان با سود سالانه ۲۳ درصد برای ۶۰ ماه چقدر میشه؟",
  "ارزش فعلی خالص با هزینه اولیه ۱۰۰ میلیون، جریان نقدی ۶۰ میلیون و ۷۰ میلیون و نرخ تنزیل ۲۰ درصد",
  "با تورم ۴۰ درصد و رشد حقوق ۲۰ درصد دستمزد واقعی چقدر تغییر کرد؟",
  "وام ۵۰ میلیون، قسط ۱ میلیون از شهریور تا آبان ۱۴۰۵ چه ارزشی داشت؟",
  "سود وام ۲۳ درصد و تورم ۴۰ درصد چه اثری روی اقساط دارد؟"
];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+" vs "+b);
test("methods match Persian questions, carry a methodological reference and use explicit inputs",()=>{
  for(const [i,k] of ["fisher","fisher","wage","dti","annuity","npv","wage"].entries()) {
    assert.equal(identify(q[i]),k);
    const r=modelResult(k,q[i]);
    assert.equal(r.data.status,i===1?"definition":"computed");
    assert.equal(r.evidence[0].kind,"methodology");
    assert.match(r.evidence[0].url,/^https:/);
  }
  assert.equal(identify(q[7]),null);
  close(modelResult("fisher",q[0]).data.values.realPct,-12.142857142857);
  close(modelResult("wage",q[2]).data.values.growthPct,-10.7142857143);
  close(modelResult("dti",q[3]).data.values.debtPct,20);
  close(modelResult("npv",q[5]).data.values.netValue,-1388888.888888889);
  close(modelResult("wage",q[6]).data.values.growthPct,-14.2857142857);
});
test("declining balance amortizes to zero including a zero-rate case and an effective rate",()=>{
  for(const [interest,basis,j] of [[0,"monthly",0],[1,"monthly",0.01],[23,"nominalAnnual",.23/12],[40,"effectiveAnnual",1.4**(1/12)-1]]) {
    const p=compute("annuity",{principal:50e6,interest,basis,months:60});
    let balance=50e6;
    for(let i=0;i<60;i++)balance=balance*(1+j)-p.payment;
    close(balance,0);
    close(p.total,p.payment*60);
  }
  assert.equal(readInputs("annuity","monthly loan payment 50 million tomans annual interest 23% for 60 months").basis,"nominalAnnual");
});
test("rejects fabricated or ambiguous model inputs, incompatible horizons, invalid denominators",()=>{
  assert.deepEqual(readInputs("fisher","inflation 40%, nominal return 23%"),{nominal:23,inflation:40});
  assert.equal(readInputs("fisher","تورم ۴۰ درصد سالانه و سود ماهانه ۲ درصد"),null);
  assert.equal(readInputs("annuity","قسط ماهانه وام ۵۰ میلیون با سود ۲۳ درصد و مدت ۶۰ ماه"),null);
  assert.equal(readInputs("dti","نسبت قسط ۲ میلیون به درآمد خالص ۱۰ میلیون"),null);
  assert.throws(()=>compute("fisher",{nominal:23,inflation:-100}));
  assert.throws(()=>compute("dti",{income:0,debt:1}));
  assert.throws(()=>compute("npv",{cost:20,discount:0,flows:[NaN]}));
  assert.equal(compute("npv",{cost:20,discount:0,flows:[10,-2,13]}).netValue,1);
  assert.throws(()=>modelResult("__proto__",q[0]));
});
test("current model receives the method, the Iranian context, the system instructions and grounded tools",async()=>{
  const response=await runAgent({lang:"fa",question:q[1],sources:{},inference:{model:"test",complete:async(messages,defs)=>{
    assert.match(messages[0].content,/Use fisher/);
    assert.match(messages[0].content,/Never import a foreign lending threshold/);
    assert.deepEqual(defs,[]);
    const receipt=JSON.parse(messages.at(-1).content);
    assert.equal(receipt.data.model,"fisher");
    assert.equal(receipt.evidence[0].id,"E1");
    return {content:"بازده را با تورم همان دوره مقایسه می‌کنیم. [E1]"};
  }}});
  assert.equal(response.method,"llm");
  assert.match(response.answer,/− 1/);
  assert.match(response.citations[0].url,/stlouisfed/);
  const tools=createTools({},new Date(),[],q[7],"fa");
  const actual=await tools.real_payments.run({});
  assert.match(actual.data.answer,/۹۱۵٬۱۱۰/);
  assert.ok(actual.evidence.some(e=>e.kind==="methodology"));
});
test("a model paraphrase cannot silently drop the final Fisher subtraction",async()=>{
  const response=await runAgent({lang:"fa",question:q[1],sources:{},inference:{model:"test",complete:async()=>({
    content:"نرخ واقعی برابر است با رشد پول تقسیم بر رشد قیمت. [E1]"
  })}});
  assert.equal(response.method,"tool_receipt");
  assert.match(response.answer,/یک کم می‌کنیم/);
  assert.match(response.answer,/− 1/);
  assert.doesNotMatch(response.answer,/برابر است با رشد پول/);
});
test("arbitrary LLM arguments cannot replace the requested calculation",async()=>{
  const response=await runAgent({lang:"en",question:"deposit interest 23% and inflation 40%",sources:{},
    inference:{model:"test",complete:async(_,defs)=>{
      assert.ok(defs.some(d=>d.function.name==="real_payments"));
      assert.ok(defs.some(d=>d.function.name==="economic_model"));
      return {tool_calls:[{name:"economic_model",arguments:{model:"fisher",nominal:999}}]};
    }}});
  assert.match(response.answer,/-12.14%/);
  assert.doesNotMatch(response.answer,/999/);
  assert.equal(response.calculation_verified,true);
});
test("live endpoint contract retains sourced answers when inference is unavailable",async()=>{
  for(const question of [q[1],q[4]]) {
    const r=await guest.fetch(new Request("https://sample.invalid/api/chat",{method:"POST",
      headers:{Origin:"https://thelouismahdi.github.io","Content-Type":"application/json","X-Ekai-Chat":"1"},
      body:JSON.stringify({question})}),{GUEST_RATE:{limit:async()=>({success:true})}});
    const result=await r.json();
    assert.equal(result.status,"answered");
    assert.equal(result.economic_model,identify(question));
    assert.equal(result.citations[0].kind,"methodology");
  }
});
