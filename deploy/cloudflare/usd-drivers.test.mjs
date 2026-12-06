import test from "node:test";
import assert from "node:assert/strict";
import { createTools } from "./agent-tools.mjs";
import guest from "./guest-worker.mjs";
import { answerWithIntelligence } from "./intelligence-runtime.mjs";
import { dayKey } from "./prediction-core.mjs";
import { matchedRemittanceWindow, usdDriversAnswer } from "./usd-drivers.mjs";

const researchQuestion = "حرکت قبلی چه چیزی روی حرکت دلار آزاد اثر داشت؟";

test("AED price comparison uses two matched closed dates and converts rials once", () => {
  const row = (day,close,open=close) => [open,"0","0",close,"","",day];
  const rows = [row("2026/12/06","920,000"),row("2026/12/05","815,000"),
    row("2026/12/04","840,000","0"),row("2026/12/03","835,000"),row("2026/11/30","820,000")];
  const day = dayKey("2026-12-05");
  const prices = new Map([[day+1,300000],[day,296000],[day-1,298000],[day-2,298000]]);
  const matched = matchedRemittanceWindow({data:rows},prices,day);
  assert.equal(matched.aed_remittance_close_toman,81500);
  assert.equal(matched.from,"2026-12-03");
  assert.equal(matched.to,"2026-12-05");
  assert.ok(matched.usd_change_pct<0 && matched.aed_remittance_change_pct<0);
  assert.equal(matchedRemittanceWindow({data:rows},prices,day+6),null);
  assert.throws(()=>matchedRemittanceWindow({data:[rows[1],rows[1]]},prices,day),/duplicate/u);
});

test("driver lookup stays historical and does not intercept global-index or barrier questions", async () => {
  const tools = createTools({},new Date("2026-12-06T07:00:00Z"));
  assert.equal(tools.equity_context,undefined);
  const receipt = await tools.usd_driver_evidence.run({recent:false});
  assert.equal(receipt.data.causal_attribution,false);
  assert.equal(receipt.data.remittance.status,"research_candidate");
  assert.ok(receipt.data.remittance.daily_move[1].at(-1).n>=300);
  assert.ok(receipt.evidence.some(source=>source.url.includes("tgju.org")));
  assert.equal(await usdDriversAnswer("هفته بعد احتمال عبور دلار از ۳۱۰ هزار چقدره و چه عاملی اثر دارد؟","fa"),null);
  assert.equal(await usdDriversAnswer("What factors drive the broad dollar index today?","en"),null);
});

test("guest and owner chat expose the same cited driver results without using an inference quota", async () => {
  const request = new Request("https://iran-ekai-public-assistant.poimu80.workers.dev/api/chat", {
    method:"POST", headers:{Origin:"https://thelouismahdi.github.io","Content-Type":"application/json","X-Ekai-Chat":"1"},
    body:JSON.stringify({question:researchQuestion, lang:"fa"}),
  });
  const response = await guest.fetch(request,{GUEST_RATE:{limit:async()=>({success:true})}});
  assert.equal(response.status,200);
  const publicResult = await response.json();
  const privateResult = await answerWithIntelligence({}, {question:researchQuestion,lang:"fa"}, {}, {useModel:false});
  assert.equal(publicResult.method,"deterministic_evidence");
  assert.match(publicResult.answer,/حوالهٔ درهم/u);
  assert.match(publicResult.answer,/۱٬۴۲۳/u);
  assert.equal(publicResult.answer,privateResult.answer);
  assert.deepEqual(publicResult.citations,privateResult.citations);
});
