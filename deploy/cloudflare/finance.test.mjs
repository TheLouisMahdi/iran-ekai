import test from "node:test";
import assert from "node:assert/strict";
import { runAgent } from "./agent.mjs";
import { answerQuestion } from "./assistant.mjs";
import { calculateFinance } from "./finance-calculations.mjs";
import { preciseFinanceAnswer } from "./finance-chat.mjs";
import { financeTopics, financialReferences } from "./finance-knowledge.mjs";

test("reviewed finance references are bilingual and distinguish Iranian republication from IFRS", () => {
  for (const topic of financeTopics) for (const lang of ["fa","en"]) {
    const response = financialReferences({topic,query:"",lang});
    assert.ok(response.data[0].summary && response.evidence.every(item=>new URL(item.url).protocol==="https:"));
  }
  const stock = financialReferences({topic:"auto",query:"روش موجودی کالا در استاندارد حسابداری ایران",lang:"fa"});
  assert.ok(stock.evidence.some(item=>item.kind==="ifrs"));
  assert.ok(stock.evidence.some(item=>item.kind==="iran_republication"));
  const numbered = financialReferences({topic:"auto",query:"استاندارد حسابداری شماره ۴۳ چیست؟",lang:"fa"});
  assert.equal(numbered.data[0].standard_number,43);
  assert.equal(numbered.evidence[0].kind,"iran_republication");
});

test("finance calculator respects units, periodic rates and invalid denominators", () => {
  const calculate = (operation, inputs) => calculateFinance({operation,inputs,currency:"IRT"}).outputs;
  assert.deepEqual(calculate("gross_margin",{sales:100e6,cogs:60e6}),{gross_profit:40e6,gross_margin_percent:40});
  assert.deepEqual(calculate("break_even",{fixed:100,price:11,variable:2}),{contribution:9,minimum_units:12});
  assert.equal(calculate("loan_payment",{principal:1200,nominal_annual_percent:0,periods:12,payments_per_year:12}).payment,100);
  assert.ok(Math.abs(calculate("loan_payment",{principal:1200,nominal_annual_percent:12,periods:12,payments_per_year:12}).payment-106.618546414)<1e-6);
  assert.ok(Math.abs(calculate("net_present_value",{cash_flows:[-100,110],periodic_percent:10}).npv)<1e-10);
  assert.deepEqual(calculate("liquidity_budget",{income:100,essentials:50,debt:30,liquid_savings:120}),{surplus:20,runway_months:1.5});
  assert.throws(()=>calculate("current_ratio",{assets:10,liabilities:0}),/invalid_finance_inputs/);
  assert.throws(()=>calculate("straight_line",{cost:10,residual:11,life:2}),/undefined_finance_result/);
  assert.throws(()=>calculate("equity",{assets:10,liabilities:4,bonus:99}),/invalid_finance_inputs/);
});

test("labelled inputs can calculate without model quota and fallback retains finance citations", async () => {
  const question = "فروش خالص ۱۰۰ میلیون تومان و بهای تمام‌شده ۶۰ میلیون تومان است. سود ناخالص چقدر است؟";
  assert.match(preciseFinanceAnswer(question,"fa").answer,/۴۰٬۰۰۰٬۰۰۰ تومان/u);
  assert.equal(preciseFinanceAnswer(question.replace("۶۰ میلیون تومان","۶۰ میلیون ریال"),"fa"),null);
  assert.equal(preciseFinanceAnswer(question+" مالیاتش چقدر است؟","fa"),null);
  const fallback = await answerQuestion({question:"برای بودجه شخصی و صندوق اضطراری چه چیزهایی لازم است؟",lang:"fa"}, {});
  assert.equal(fallback.method,"deterministic_evidence");
  assert.ok(fallback.citations.some(source=>source.url.includes("consumerfinance.gov")));
});

test("model-called finance tool displays its verified result despite a contradictory generated answer", async () => {
  const inference = {
    model:"inference-test",
    async complete(messages, tools) {
      if (messages.at(-1).role === "tool") {
        assert.equal(JSON.parse(messages.at(-1).content).data.outputs.gross_margin_percent,40);
        return {content:"Gross margin is 55% [E1]."};
      }
      assert.ok(tools.some(item=>item.function.name==="finance_reference"));
      return {tool_calls:[{id:"finance",function:{name:"finance_calculation",
        arguments:JSON.stringify({operation:"gross_margin",inputs:{sales:100,cogs:60},currency:"USD"})}}]};
    },
  };
  const result = await runAgent({inference,sources:{},question:"Calculate gross margin.",lang:"en"});
  assert.match(result.answer,/40%/);
  assert.doesNotMatch(result.answer,/55%/);
  assert.equal(result.trace[0].name,"finance_calculation");
  assert.ok(result.citations.length);
});
