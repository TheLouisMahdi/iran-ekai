import test from "node:test";
import assert from "node:assert/strict";
import { dayKey } from "./prediction-core.mjs";
import { iranTaxAnswer, iranTaxReference } from "./iran-tax.mjs";
import { compareEquityAndFx, equityAnswer, parseEquityArchive } from "./equity-market.mjs";

const now = new Date("2026-12-01T05:30:00Z");
const today = dayKey("2026-12-01");

test("Iranian tax answers use the reviewed year and keep mutually distinct classifications", () => {
  const vat = iranTaxAnswer("نرخ عمومی مالیات بر ارزش افزوده امسال چنده؟","fa",now);
  assert.match(vat.answer,/۱۰٪/u);
  assert.equal(vat.citations.length,2);
  assert.equal(iranTaxAnswer("نرخ عمومی ارزش افزوده ۱۴۰۴؟","fa",now).status,"partial");
  assert.equal(iranTaxAnswer("نرخ عمومی ارزش افزوده ۱۴۰۵ طلا چند است؟","fa",now),null);
  assert.equal(iranTaxAnswer("نرخ عمومی مالیات ارزش افزوده در امارات چقدره؟","fa",now),null);
  assert.match(iranTaxAnswer("سقف معافیت مشاغل ماده ۱۰۱ در ۱۴۰۵ چقدره؟","fa",now).answer,/۲۸۰٬۰۰۰٬۰۰۰/u);
  assert.match(iranTaxAnswer("فروش ملک مالیات ارزش افزوده داره؟","fa",now).answer,/نقل‌وانتقال/u);
  assert.equal(iranTaxReference({topic:"general_vat",year:1405,lang:"en"},now).data.rate_percent,10);
});

test("stock history ignores the open session, blank OHLC and duplicate carry-forward bars", () => {
  const row = values=>"<tr>"+values.map(value=>"<td>"+value+"</td>").join("")+"</tr>";
  const body = [
    ["۱۰ آذر ۱۴۰۵","۱۰","۱۱","۹","۱۰"],
    ["۹ آذر ۱۴۰۵","۲۱","۲۲","۲۰","۲۲"],
    ["۸ آذر ۱۴۰۵","۲۰","۲۱","۱۹","۲۰"],
    ["۷ آذر ۱۴۰۵","۱۹","۲۰","۱۸","۱۹"],
    ["۶ آذر ۱۴۰۵","۱۹","۱۹","۱۹","۱۹"],
    ["۵ آذر ۱۴۰۵","—","—","—","۱۹"],
  ].map(row).join("");
  const html = '<table class="htable"><thead><tr><th>پایانی</th></tr></thead><tbody>'+body+'</tbody></table>';
  assert.deepEqual(parseEquityArchive(html,"htable",today),[[today-3,19],[today-2,20],[today-1,22]]);
});

test("equity comparisons use matched dates and divide gross returns rather than subtracting percentages",async()=>{
  const equity = {rows:[[today-8,100],[today-4,111],[today-2,120],[today-1,123]],
    source:{url:"https://tindex.app/indicators/stock-energy/TEDPIX/",name:"Tindex"}};
  const fx = {prices:new Map([[today-8,1000],[today-2,1100],[today-3,8000]]),generated:now.toISOString()};
  const data = compareEquityAndFx(equity,fx,7,today);
  assert.equal(data.latest.points,123);
  assert.equal(data.last_date,"2026-11-29");
  assert.equal(data.index_relative_to_usd_percent,9.09);
  const result = await equityAnswer("اثر بورس، دلار و مسکن این هفته؟","fa",now,{
    indexHistory:async()=>equity, priceHistory:async()=>({series:fx}),
  });
  assert.match(result.answer,/۹٫۰۹٪/u);
  assert.match(result.answer,/قیمت معاملاتی هر متر/u);
  assert.equal(result.citations.length,2);
});
