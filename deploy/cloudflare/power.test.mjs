import test from "node:test";
import assert from "node:assert/strict";
import {power,monthsBetween} from "./power.mjs";
import {nationalHistory,offsetMonth} from "./power-index.mjs";
import {powerAnswer,powerIntent} from "./power-chat.mjs";
import food from "./food-release.mjs";
import guest from "./guest-worker.mjs";
const history=nationalHistory();
const loan={amount:50e6,payment:1e6,from:"1405-06",to:"1405-08"};
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+" vs "+y);

test("loan cash flows are deflated once from origination and exclude month zero",()=>{
 const p=power(loan,history);
 assert.equal(p.rows.length,2);
 close(p.rows[0].real,1e6*729.8/761.8);
 close(p.rows[1].real,1e6*729.8/797.5);
 close(p.schedule.mean,(p.rows[0].real+p.rows[1].real)/2);
 assert.equal(p.nominalTotal,2e6);
 close(p.cash.real,50*p.rows[1].real);
 assert.equal(p.schedule.min.i,2);
 assert.equal(p.schedule.max.i,1);
 assert.equal(p.secondary,true);
});
test("effective annual and monthly inflation, zero inflation, deflation and missing levels",()=>{
 const p=power({...loan,months:12,rate:50});
 close(p.cash.real,50e6/1.5);
 close(p.cash.lossPct,100/3);
 close(p.cash.replacement,75e6);
 close(p.rows.at(-1).real,1e6/1.5);
 close(power({...loan,months:2,frequency:"monthly",rate:10}).rows[1].real,1e6/1.21);
 close(power({...loan,months:50,rate:0}).schedule.sum,50e6);
 assert.ok(power({...loan,months:2,rate:-10}).cash.loss<0);
 assert.throws(()=>power({...loan,rate:-100,months:12}),/rate/);
 assert.throws(()=>power(loan,{...history,"1405-07":null}),/coverage/);
 assert.throws(()=>power({...loan,payment:0},history),/amount/);
 assert.throws(()=>power({...loan,from:"1405-09"},history),/months/);
 assert.equal(offsetMonth("1404-12",1),"1405-01");
 assert.equal(monthsBetween("1404-12","1405-01"),1);
});
test("food dispersion is the mean of paired losses and excludes missing pairs, basket and FX",()=>{
 const data=[{period:loan.from,prices:{rice:100,sugar:90,oil:0,eggs:100},usd:{mean:2}},
 {period:loan.to,prices:{rice:200,sugar:60,oil:12,eggs:null},usd:{mean:3}}];
 const p=power({...loan,payment:null},history,data);
 assert.equal(p.lossRange.count,2);
 close(p.lossRange.mean,0);
 assert.equal(p.lossRange.min.id,"sugar");
 assert.equal(p.lossRange.max.id,"rice");
 close(p.usd.real,50e6*2/3);
 assert.equal(p.basket,null);
 assert.throws(()=>power({...loan,basis:"basket"},history,data),/coverage/);
});
test("official index supersedes republications and cannot be mixed with another base",()=>{
 const row={index:798,scope:"national_households",period:"1405-08",source_url:"https://amar.org.ir/release",base_year:1400};
 assert.equal(nationalHistory({latest:row})[row.period].index,798);
 assert.equal(nationalHistory({latest:{...row,base_year:1395}})[row.period].index,797.5);
});
test("Persian loan and cash prompts distinguish mandatory parameters and illustrative dates",async()=>{
 const ask=q=>powerAnswer(q,"fa",{food});
 const sample=await ask("اگه ۵۰ میلیون وام بگیرم هر ماه قسطش یک میلیون باشه");
 assert.match(sample.answer,/مثال|نمونه/);
 assert.match(sample.answer,/میانگین/);
 assert.equal(powerIntent("وام ۵۰۰ میلیون ریال با قسط ۱۰ میلیون ریال").payment,1e6);
 assert.equal(powerIntent("۵۰ میلیون وام با یه میلیون قسط").payment,1e6);
 assert.equal(powerIntent("وام ۵۰ میلیون و ۱ میلیون قسط").payment,1e6);
 assert.equal(powerIntent("وام ۵۰ میلیون قسط ماهی ۱ میلیون برای ۶۰ ماه تورم ۳ درصد در ماه").frequency,"monthly");
 assert.equal(powerIntent("50 million toman loan monthly payment 1 million toman").amount,50e6);
 const past=await ask("ارزش ۵۰ میلیون از اردیبهشت تا آبان ۱۴۰۵ چقدر بی ارزش شده؟");
 assert.match(past.answer,/کمترین/);
 assert.match(past.answer,/بیشترین/);
 assert.equal((await ask("قدرت خرید ۵۰ میلیون در سال ۱۳۹۸")).status,"needs_input");
 assert.equal((await ask("قسط ۱ میلیون با تورم ۴۰ درصد برای ۱۲ ماه")).status,"needs_input");
 assert.equal((await ask("وام ۵۰ میلیون با اقساط ۱ میلیون برای ۱۲ ماه تورم سالانه ۴۰ درصد")).status,"answered");
 assert.equal(await ask("ارزش دلاری یک میلیون تومان ماه پیش"),null);
 assert.equal(await ask("قیمت مرغ در آبان ۱۴۰۵"),null);
 assert.equal(await ask("قیمت پژو ۲۰۷"),null);
});
test("anonymous chat answers the loan without inference or remote data sources",async()=>{
 const response=await guest.fetch(new Request("https://example.org/api/chat",{method:"POST",
 headers:{Origin:"https://thelouismahdi.github.io","Content-Type":"application/json","X-Ekai-Chat":"1"},
 body:JSON.stringify({question:"وام ۵۰ میلیون قسط ۱ میلیون از ۱۴۰۵/۰۶ تا ۱۴۰۵/۰۸"})}),{GUEST_RATE:{limit:async()=>({success:true})}});
 const reply=await response.json();
 assert.equal(reply.method,"economic_calculation");
 assert.match(reply.answer,/جمع واقعی/);
 assert.ok(reply.citations.some(s=>s.url.endsWith("power.html")));
});
