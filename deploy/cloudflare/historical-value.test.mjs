import test from "node:test";
import assert from "node:assert/strict";
import { historicalValueAnswer, historicalValueIntent } from "./historical-value.mjs";
import { dayKey } from "./prediction-core.mjs";

const now = Date.parse("2026-12-01T05:00:00Z");
const question = "اگر هر روز 50 هزار تومن من بگیرم\nبا توجه به تورم فعلی اخر ماه ارزش دلاری یک میلیون و پونصد با یک میلیون پونصد در همون روز چقدر فرق داره؟\nماه پیش تا همین امروز باشه";
const from = dayKey("2026-11-01");
const to = dayKey("2026-12-01");
const release = { period:"1405-07", source_url:"https://amar.org.ir/Portals/0/Articles/shg0507.pdf", monthly_percent:"4.4" };
const sources = {
  priceHistory:async () => ({ series:{ prices:new Map([[from,271209.76],[to-1,296000]]), generated:"2026-12-01T04:57:54Z" } }),
  market:async () => ({ quotes:{ usd:{ value:296400, unit:"IRT", stale:false,publisher_updated_at:"2026-12-01T04:57:07Z" } } }),
  official:async () => ({ latest:release }),
};

test("compound Persian wage question compares dollars and labels the separate inflation scenario", async () => {
  assert.deepEqual(historicalValueIntent(question, now), {
    status:"ready", from, to, inflation:true, amount:1500000, dailyPay:50000, wages:1500000,
  });
  const response = await historicalValueAnswer(question, "fa", sources, now);
  assert.equal(response.method, "economic_calculation");
  assert.equal(response.citations.length, 3);
  assert.match(response.answer, /۵٫۵۳۰۸ دلار/u);
  assert.match(response.answer, /۵٫۰۶۰۷ دلار/u);
  assert.match(response.answer, /مهر ۱۴۰۵.*۴٫۴٪/u);
  assert.match(response.answer, /۱٬۴۳۶٬۷۸۲.*سناریو/u);
});

test("older USD data stays dated and source loss does not suppress the inflation calculation", async () => {
  const fallback = await historicalValueAnswer(question, "fa", { ...sources, market:async () => ({}) }, now);
  assert.equal(fallback.status, "partial");
  assert.match(fallback.answer, /۹ آذر ۱۴۰۵، میانگین روزانه/u);
  const outage = await historicalValueAnswer(question, "fa", { ...sources, priceHistory:async () => { throw Error("source"); } }, now);
  assert.equal(outage.status, "partial");
  assert.match(outage.answer, /دادهٔ کافی.*۱۰ آبان/u);
  assert.match(outage.answer, /۱٬۴۳۶٬۷۸۲/u);
  assert.equal(historicalValueIntent("تورم آخرین ماه چقدر است؟", now), null);
});
