import assert from "node:assert/strict";
import test from "node:test";
import { basket, compare, core, observations, previousMonth } from "./food.mjs";
import { foodAnswer } from "./food-chat.mjs";
import { createTools } from "./agent-tools.mjs";
import { answerWithIntelligence } from "./intelligence-runtime.mjs";
import guest from "./guest-worker.mjs";
import { parseChart, monthlyUsd, parsePrices } from "./food-source.mjs";
import { dayKey } from "./prediction-core.mjs";
import { foodPanel } from "./ui-food.mjs";
import { marketPanel } from "./ui-market.mjs";

test("fixed quantities reconcile to the urban price table and upward contributions", () => {
  const result = compare("1405-08");
  assert.equal(core.length,7);
  assert.equal(result.cost,4606734.4);
  assert.equal(result.before,4343967.5);
  assert.equal(result.contributions[0].id,"chicken");
  assert.equal(result.contributions[0].toman,122468);
  assert.ok(Math.abs(result.contributions.reduce((total,r)=>total+r.toman,0)-(result.cost-result.before))<1e-6);
  assert.ok(Math.abs((1+result.growth/100)*(1+result.purchasingPower/100)-1)<1e-10);
  assert.equal(result.gap.toFixed(2),"1.98");
  assert.equal(result.yoy.liquid,340.7);
  assert.equal(result.prices.oil.now,489295);
});

test("invalid and missing inputs do not silently shrink the basket or bridge months", () => {
  assert.equal(previousMonth("1405-01"),"1404-12");
  assert.equal(compare("1405-01").cost,null);
  assert.equal(compare("1405-02").growth,null);
  for (const bad of [0,NaN,null,-1,"100"]) assert.equal(basket({...observations.at(-1).prices,rice:bad}),null);
  assert.equal(compare("1405-08","1405-07",observations.slice(-1)).gap,null);
  assert.equal(compare("1405-07").prices.pasta.change,null);
  assert.equal(compare("1405-06").prices.pasta.now,null);
  assert.equal(compare("1405-06").prices.yogurt.change,null);
  assert.equal(compare("1405-08","1405-08"),null);
  assert.equal(compare("1392-08"),null);
});

test("USD means require all UTC dates of exactly one Solar Hijri month", () => {
  const start = dayKey("2026-03-21");
  const prices = new Map(Array.from({length:31},(_,i)=>[start+i,100+i]));
  prices.set(start-1,99999);
  prices.set(start+31,99999);
  const period="1405-01";
  assert.deepEqual(monthlyUsd(prices,[period]).get(period),{mean:115,days:31});
  prices.delete(start+30);
  assert.equal(monthlyUsd(prices,[period]).has(period),false);
});

test("chart importer rejects wrong units, future periods, invalid data and code", () => {
  assert.throws(()=>parsePrices([[{}, {}, {ct:{s:[{v:"قیمت واحد (ریال)"}]}},{value:"اقلام کالابرگ"}]]),/header/);
  const encode = s=>new TextEncoder().encode(s);
  const page = chart=>encode("<script>window.infographicData="+JSON.stringify({
    elements:{content:{content:{entities:{x:{props:{chartData:chart}}}}}},
  })+";</script>");
  const now = Date.parse("2026-12-15");
  assert.throws(()=>parseChart(page({sheetnames:["آذر ۱۴۰۵"],data:[[]]}),parsePrices,now),/period/);
  assert.throws(()=>parseChart(encode("<script>window.infographicData=run();</script>"),parsePrices,now),/missing/);
  assert.throws(()=>parseChart(page({sheetnames:[],data:[]}),parsePrices,now),/count/);
});

test("price and packaged-rate questions stay distinct in Persian and English", () => {
  const eggs=foodAnswer("قیمت تخم‌مرغ امروز چنده؟","fa");
  assert.equal(eggs.status,"partial");
  assert.match(eggs.answer,/۳۴۹٬۴۹۶/);
  assert.doesNotMatch(eggs.answer,/۳۴۰٬۸۶۶/);
  assert.match(foodAnswer("قیمت روغن مایع","fa").answer,/۳۴۰٫۷٪/);
  assert.match(foodAnswer("price of pasta in 1405-06","en").answer,/No consistent price/);
  assert.match(foodAnswer("packaged food prices","en").answer,/Canned tuna/);
  assert.equal(foodAnswer("قیمت مرغ فروردین ۱۴۰۳","fa").status,"unavailable");
  assert.equal(foodAnswer("پیش‌بینی قیمت برنج","fa").status,"unavailable");
  for (const q of ["قیمت دلار", "قیمت نفت برنت", "تورم مرکز آمار", "USD price", "gold or crude oil"])
    assert.equal(foodAnswer(q,"fa"),null);
});

test("a nearly flat dollar prompt chooses a matched window and cites announcements separately", () => {
  const result=foodAnswer("وقتی دلار ثابت بود چه اتفاقی برای خوراکی‌ها افتاد؟","fa");
  assert.match(result.answer,/خرداد ۱۴۰۵/);
  assert.match(result.answer,/۳٫۹۷٪/);
  assert.match(result.answer,/۰٫۲۶٪/);
  assert.match(result.answer,/۳٫۷۱ واحد درصد/);
  assert.match(result.answer,/2026-06-02/);
  assert.doesNotMatch(result.answer,/2026-11-04/);
  assert.match(result.answer,/ثابت نمی‌کند/);
  assert.ok(result.citations.some(c=>c.url.includes("treasury.gov")));
  const two=foodAnswer("برنج از اردیبهشت تا مهر ۱۴۰۵","fa");
  assert.match(two.answer,/۴۲۷٬۱۶۲/);
  assert.match(two.answer,/اردیبهشت/);
});

test("guest, owner and research tool share evidence without a model or a network request",async()=>{
  const input={question:"food basket vs USD in 1405-08",lang:"en"};
  const owner=await answerWithIntelligence({},input,{}, {useModel:false});
  const response=await guest.fetch(new Request("https://example.test/api/chat",{method:"POST",headers:{
    Origin:"https://thelouismahdi.github.io","Content-Type":"application/json","X-Ekai-Chat":"1",
  },body:JSON.stringify(input)}),{GUEST_RATE:{limit:async()=>({success:true})}});
  const publicResult = await response.json();
  assert.equal(publicResult.answer,owner.answer);
  assert.match(owner.answer,/4,606,734/);
  const tool=createTools({},new Date()).food_basket;
  const receipt=await tool.run({period:"1405-08"});
  assert.equal(receipt.data.basket_toman,4606734.4);
  assert.equal(receipt.data.items.length,11);
  assert.equal((await tool.run({period:"1399-01"})).data.status,"unavailable");
});

test("board contains monthly selectors, source links, methodology and separate annual data",()=>{
  for (const lang of ["fa","en"]) {
    const html=marketPanel(lang,{quotes:{},providers:{}});
    assert.match(html,/data-filter="food"/);
    assert.match(html,/data-live-prices/);
    assert.equal(html.match(/data-food-period=/g).length,observations.length);
    assert.equal(html.match(/data-food-period="[^"]+">/g).length,1);
    assert.match(html,/factnameh.com/);
  }
  assert.match(foodPanel("en"),/same month last year/);
  assert.match(foodPanel("fa"),/سبد آزمایشی/);
});
