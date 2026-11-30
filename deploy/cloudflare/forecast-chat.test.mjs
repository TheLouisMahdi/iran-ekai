import test from "node:test";
import assert from "node:assert/strict";
import { historicalPeaks, exceedanceProbability } from "./barrier-model.mjs";
import { conversationTopic, currentPrediction, forecastAnswer, forecastIntent } from "./forecast-chat.mjs";

test("Persian chat retains multiple assets through forecasts, scenarios, and comparison", async () => {
  let state = conversationTopic("دلار و تتر چندن؟", [], null, null);
  assert.deepEqual(state, { assets:["usd", "usdt"], horizon:null });
  state = conversationTopic("۷ روز دیگه چه قیمتی دارن؟", [], null, state);
  assert.deepEqual(state, { assets:["usd", "usdt"], horizon:7 });
  assert.equal(forecastIntent("چرا؟", [], null, state).explaining, true);
  assert.deepEqual(conversationTopic("اگه بانک مرکزی ارز تزریق کنه چی؟", [], null, state), state);
  state = conversationTopic("سه ماه بعدش چی می‌شه؟", [], null, state);
  assert.equal(state.horizon, "3mo");
  assert.deepEqual(forecastIntent("با طلا مقایسه کن", [], null, state).assets, ["usd","usdt","gold-18k"]);
  assert.equal(forecastIntent("قیمت تتر ۲۴ ساعت دیگه", [], null).horizon, 1);
  assert.equal(forecastIntent("احتمالش چقدره؟", [], null, {assets:["usd"],horizon:7}).horizon, 7);
  assert.equal(forecastIntent("What is the seven-day forecast for 18K gold?").horizon, 7);
  assert.equal(forecastIntent("دلار دو هفته پیش چند بود", [], null), null);
  assert.match((await forecastAnswer("اگه تتر بازگشایی بشه چی", "fa", {}, [], null, state)).answer, /مشروط/u);
});

test("chat looks up cache and only returns a newly issued forecast after rereading archive", async () => {
  const steps = [];
  const result = await currentPrediction(async (path,input) => {
    steps.push(path);
    assert.equal(input.target,"usd");
    if (path === "/update-prediction") return { status:"issued" };
    if (steps.length === 1) return { status:"unavailable" };
    return { status:"experimental", id:"issued", evidence:{unit:"toman/USD"}, features:{level:100},
      performance:{n:1,coverage:{80:0.6},mae:{persistence:20,ensemble:10}} };
  },"usd",7);
  assert.deepEqual(steps, ["/lookup-prediction","/update-prediction","/lookup-prediction"]);
  assert.equal(result.id, "issued");
  assert.equal(result.reference, 100);
  assert.equal((await currentPrediction(assert.fail,"usd",365)).reason,"unsupported_model");
});

test("threshold questions use the supplied amount and an explicit daily crossing event", async () => {
  const question = "هفته بعد چقدر احتمال داره دلار از ۳۱۰ هزار تومن رد بشه؟";
  assert.deepEqual(forecastIntent(question).barrier, { status:"ready", threshold:310000 });
  assert.equal(forecastIntent("احتمال عبور تتر از ۳۲۰٬۰۰۰ تومان در ۷ روز بعد؟").horizon, 7);
  assert.equal(forecastIntent("What is the chance USD exceeds 3,100,000 rials next week?").barrier.threshold, 310000);
  assert.equal(forecastIntent("احتمال عبور دلار از ۳۱۰۰۰۰ تومان در هفته بعد").barrier.threshold, 310000);
  assert.equal(forecastIntent("احتمال عبور از ۳۱۰ تومن؟", [], null, { assets:["usd"], horizon:7 }).horizon, 7);
  const reply = await forecastAnswer(question, "fa", { prediction:async (target, horizon, threshold) => {
    assert.deepEqual([target, horizon, threshold], ["usd", 7, 310000]);
    return { status:"experimental", horizon_days:7, target_day:"2026-12-07",
      direction_probability:{up:.65}, crossing:{value:.26,windows:351,holdout:92},
      evidence:{url:"https://nerkhara.com/api/v1/history/usd.json",generated:"2026-11-30T18:07:54Z"} };
  } });
  assert.match(reply.answer, /۳۱۰٬۰۰۰.*۲۶٪/u);
  assert.match(reply.answer, /2026-12-01.*2026-12-07/u);
  assert.doesNotMatch(reply.answer, /۶۵٪/u);
});

test("the crossing statistic is strict and excludes future observations", () => {
  const prices = new Map(Array.from({length:400}, (_, i) => [i, 100 + i % 13]));
  const ratios = historicalPeaks(prices, 375, 7);
  prices.set(380, 100000);
  assert.deepEqual(historicalPeaks(prices, 375, 7), ratios);
  assert.ok(exceedanceProbability(ratios, 1.02) > exceedanceProbability(ratios, 1.08));
  assert.equal(exceedanceProbability(Array(50).fill(1), 1), 2 / 54);
});
