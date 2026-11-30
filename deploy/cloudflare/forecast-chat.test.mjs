import test from "node:test";
import assert from "node:assert/strict";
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
