import test from "node:test";
import assert from "node:assert/strict";
import guest from "./guest-worker.mjs";
import retired, * as retained from "./retired.mjs";
import { PublicEconomy,acceptSector,mergeFood } from "./public-archive.mjs";
import {parseMaterials,parseCars,parseHousing,verifyHousing} from "./sector-source.mjs";
import baseline from "./sector-release.mjs";
import food from "./food-release.mjs";
import {foodAnswer} from "./food-chat.mjs";
import {frameCost,sectorAnswer,move} from "./sectors.mjs";
import {foodPanel} from "./ui-food.mjs";

test("retired service cannot serve the old panel or access private archives", async () => {
  const inaccessible = new Proxy({}, {get(){throw Error("unexpected access");}});
  for (const route of ["/", "/owner", "/api/profile", "/api/chat"]) {
    const req = new Request("https://example.org" + route);
    for (const service of [retired, ...["OfficialCpiArchive", "MarketQuoteArchive", "IntelligenceArchive"].map(k=>new retained[k](inaccessible))]) {
      assert.equal((await service.fetch(req, inaccessible)).status, 410);
    }
  }
  assert.equal(retired.scheduled, undefined);
});

const now=Date.parse("2026-12-15T12:30:00Z");
const table=market=>'<tr><th>نام خودرو</th><th>قیمت کارخانه</th><th>قیمت بازار</th></tr>'+
  '<tr><td>پژو 207 TU3 مدل 1405</td><td>1,000,000,000 تومان 0٪ 1 ساعت پیش</td><td>'+market+'</td></tr>';
function instance() {
  const store=new Map();
  const storage={
    get:async key=>Array.isArray(key)?new Map(key.filter(k=>store.has(k)).map(k=>[k,store.get(k)])):store.get(key),
    put:async(key,v)=>typeof key==="string"?store.set(key,v):Object.entries(key).forEach(([k,v])=>store.set(k,v)),
  };
  return new PublicEconomy({storage});
}
test("Car.ir market column stays separate from factory, old estimates and other variants",()=>{
  const page=table("2,790,000,000 تومان -1.8٪ 7 ساعت پیش");
  assert.equal(parseCars(page,now).peugeot.price,2790000000);
  for (const invalid of [page.replace("تومان -","ریال -"),page.replace("7 ساعت","3 ماه"),
    page.replace("TU3","TU5"),page.replace("قیمت بازار","قیمت نمایندگی"),table("---")])
    assert.deepEqual(parseCars(invalid,now),{});
  assert.throws(()=>parseCars(page+page.replace("2,790","2,890"),now),/conflict/);
});
test("materials and housing require stable units, positive amounts and sufficient listing counts",()=>{
  const row='<li data-s="CEMENT_TIP_2_425_PAKTI"><b>سیمان تیپ ۲ (۴۲۵) پاکتی</b><b data-f="p">۴٬۸۸۵٬۴۰۰</b><small data-f="u">تومان/تن</small><span data-f="alt">بورس کالا</span><span title="تاریخ این نرخ: ۲۳ آذر ۱۴۰۵"></span></li>';
  assert.equal(parseMaterials(row,now).cement.price,4885400);
  assert.deepEqual(parseMaterials(row.replace("تومان/تن","تومان/کیلو"),now),{});
  assert.deepEqual(parseMaterials(row.replace("۲۳ آذر","۲۷ آذر"),now),{});
  const list="قیمت مسکن در شهرهای ایران شهر میانه هر متر آپارتمان تعداد آگهی <tr><td>تهران</td><td>۳۰۷٫۱ میلیون</td><td>۱٬۰۰۰</td></tr>";
  assert.equal(parseHousing(list,now,"cities").tehran.price,307100000);
  assert.deepEqual(parseHousing(list.replace("۱٬۰۰۰","۱۶"),now,"cities"),{});
  assert.throws(()=>verifyHousing(baseline.cities,{tehran_toman:32}),/mismatch/);
  assert.equal(frameCost(baseline.materials),50*108225+0.175*4885400);
});
test("failed and partial checks preserve last observations, duplicates and mismatched model years do not produce returns",async()=>{
  const db=instance();
  const first=await db.refresh("cars",now,async()=>baseline.cars);
  assert.equal(first.status,"ok");
  assert.equal((await db.refresh("cars",now,assert.fail)).status,"ok");
  const failed=await db.refresh("cars",now+1,async()=>{throw Error("no_matching_prices");});
  assert.equal(failed.status,"unavailable");
  const {feeds}=await db.snapshot();
  assert.equal(feeds.cars.values.peugeot.price,2790000000);
  const current=acceptSector(baseline.cars,{...baseline.cars,values:{dena:baseline.cars.values.dena}});
  assert.ok(current.values.peugeot.retained_at);
  const view={...baseline.cars,prior:{1:baseline.cars,7:{values:{dena:{price:1000,modelYear:1404}}}}};
  assert.equal(move(view,"dena",1),0);
  assert.equal(move(view,"dena",7),null);
  assert.equal(move(view,"dena",30),null);
});
test("a new food month flows through chat and page without a build, regressive releases fail",async()=>{
  const row={...food.observations.at(-1),period:"1405-09"};
  const next=mergeFood(food,{...food,observations:[row]});
  assert.match(foodPanel("fa",next),/آذر ۱۴۰۵/);
  assert.match(foodAnswer("قیمت مرغ","fa",next).answer,/آذر ۱۴۰۵/);
  assert.throws(()=>mergeFood(next,food),/regressed/);
  const db=instance();
  const partial={...food,observations:[food.observations.at(-1),row].map(r=>({...r,usd:null,yoy:{}}))};
  assert.equal((await db.refresh("food",now,null,async()=>partial)).status,"partial");
  const saved=(await db.snapshot()).food.observations;
  assert.deepEqual(saved.at(-2).usd,food.observations.at(-1).usd);
  assert.equal(saved.at(-1).usd,null);
  assert.equal(saved.at(-1).period,row.period);
});
test("public cron dispatch and anonymous read-only endpoints do not use owner bindings",async()=>{
  const calls=[];
  const ns={getByName:name=>({fetch:async(url,init)=>{
    assert.equal(name,"public-v1");
    const path=new URL(url).pathname;
    calls.push([path,init?.method]);
    return Response.json(path==="/tick"?["cars","housing","materials","food"]:{ok:true});
  }})};
  const env={PUBLIC_ECONOMY:ns,PUBLIC_MARKETS:ns,PUBLIC_CPI:ns};
  await guest.scheduled({scheduledTime:Date.parse("2026-12-15T12:17:00Z")},env);
  assert.deepEqual(calls.map(c=>c[0]).sort(),["/cars","/collect","/collect","/food","/housing","/materials","/tick"]);
  for (const path of ["/api/economy","/official-cpi.json","/markets.json","/market-history.json"]) {
    const res=await guest.fetch(new Request("https://example.org"+path),env);
    assert.equal(res.status,200);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"),"*");
    assert.equal((await guest.fetch(new Request("https://example.org"+path,{method:"POST"}),env)).status,404);
  }
  for (const path of ["/owner","/admin","/api/profile","/api/memory","/collect","/tick"])
    assert.equal((await guest.fetch(new Request("https://example.org"+path),env)).status,404);
});
test("assistant distinguishes offers and model-specific prices from scenarios",()=>{
  assert.match(sectorAnswer("قیمت متری سعادت آباد","fa").answer,/۷۵۰٬۰۰۰٬۰۰۰/);
  assert.match(sectorAnswer("قیمت ۲۰۷","fa").answer,/TU3/);
  assert.match(sectorAnswer("آیا رشد مصالح موجب افزایش قیمت مسکن است؟","fa").answer,/پیش‌بینی نمی‌کند/);
  const mixed=sectorAnswer("گرونی مصالح روی قیمت متری خونه در یوسف‌آباد چه اثری داره؟","fa").answer;
  assert.match(mixed,/یوسف آباد/);
  assert.match(mixed,/میلگرد/);
  assert.doesNotMatch(mixed,/اصفهان|زعفرانیه/);
  assert.equal(sectorAnswer("تورم خوراکی","fa"),null);
});
