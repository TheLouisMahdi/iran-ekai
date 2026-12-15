import {power,rangeOf} from "./power.mjs";
import {nationalHistory} from "./power-index.mjs";
import {normalize} from "./persian.mjs";
import {foods} from "./food-catalog.mjs";
import {monthName,number,percent,foodSources,basket} from "./food.mjs";
import {tableRegion,escape} from "./ui-table.mjs";
import {publicJson} from "./live.mjs";
import seed from "./food-release.mjs";

const lang=document.documentElement.lang, t=(a,b)=>lang==="fa"?a:b;
const form=document.querySelector("#power-form"),output=document.querySelector("#power-result");
const inputs=form.elements, status=document.querySelector("#power-status");
const month=p=>monthName(p,lang), n=(v,d=0)=>number(v,lang,d);
const toman=t("تومان","tomans");
const num=key=>{
 const raw=normalize(inputs[key].value);
 if(!/^[+-]?(?:\d+|\d{1,3}(?:[,٬]\d{3})+)(?:\.\d+)?$/.test(raw)) throw Error("value");
 return Number(raw.replace(/[,٬]/g,""));
};
let history=nationalHistory(),food=seed,edited=false;
const card=(title,body,cl="")=>`<article class="panel data-panel ${cl}"><h2>${title}</h2>${body}</article>`;
const tiles=items=>'<div class="power-tiles">'+items.map(([name,v,label])=>
  `<div><span>${name}</span><strong><bdi>${n(v)}</bdi></strong><small>${label??toman}</small></div>`).join("")+"</div>";
const table=(title,headers,rows)=>tableRegion(title,"<table><thead><tr>"+headers.map(x=>"<th>"+x+"</th>").join("")+
 "</tr></thead><tbody>"+rows.map(r=>"<tr>"+r.map((v,i)=>i===0?"<th scope='row'>"+v+"</th>":"<td><bdi>"+v+"</bdi></td>").join("")+"</tr>").join("")+"</tbody></table>");
function dates(keep=false) {
 const options=inputs.basis.value==="basket"?food.observations.filter(r=>basket(r.prices)).map(r=>r.period):Object.keys(history).sort();
 for(const key of ["from","to"]) {
  const select=inputs[key],old=select.value;
  select.replaceChildren(...options.map(p=>new Option(month(p),p)));
  select.value=keep&&options.includes(old)?old:options.at(key==="from"?-3:-1)??options[0];
 }
}
function render() {
 const basis=inputs.basis.value, loan=inputs.mode.value==="loan", simulation=["annual","monthly"].includes(basis);
 for(const key of ["from","to","months","rate","payment"]) {
   const hidden=key==="payment"?!loan:["from","to"].includes(key)?simulation:!simulation;
   inputs[key].parentElement.hidden=hidden;
   inputs[key].disabled=hidden;
 }
 try {
  const result=power({amount:num("amount"),payment:loan?num("payment"):null,from:inputs.from.value,to:inputs.to.value,
    basis:simulation?"national":basis,rate:simulation?num("rate"):null,frequency:simulation?basis:"annual",
    months:simulation?num("months"):null},history,food.observations);
  const {cash,rows,schedule,lossRange:r,items,secondary}=result;
  const rowName=row=>row.period?month(row.period):t("ماه ","Month ")+n(row.i);
  const heading=simulation?t("سناریوی فرضی","Hypothetical scenario")+" · "+n(result.count)+t(" ماه"," months"):
     month(result.from)+t(" تا "," to ")+month(result.to);
  const html=[card(heading,
   "<p>"+(simulation?t("بر پایهٔ فرض شما، بدون پیش‌بینی","Based on your assumption"):
    basis==="basket"?t("سبد ثابت هفت خوراکی","Fixed food basket"):secondary?t("شاخص ملی با استفاده از بازنشرهای ثانویه","National CPI using secondary reports"):t("شاخص ملی","National CPI"))+
   " · "+t("تغییر سطح قیمت ","Price change ")+"<bdi>"+percent((rows.at(-1).ratio-1)*100,lang)+"</bdi></p>"+
   tiles([[t("ارزش واقعی مبلغ اولیه","Real value of initial cash"),cash.real],
     [cash.loss>=0?t("افت قدرت خرید","Buying power lost"):t("افزایش قدرت خرید","Buying power gained"),Math.abs(cash.loss),toman+" · "+n(Math.abs(cash.lossPct),2)+"%"],
     [t("مبلغ لازم برای جبران","Equivalent amount needed"),cash.replacement]])+
   "<p>"+t("اگر مبلغ اولیه نقد می‌ماند، ارزش آن در پایان بازه به قیمت ماه شروع محاسبه می‌شد.","Real value assumes the original cash was held unchanged until the end.")+"</p>","power-hero")];
  const stats=schedule??rangeOf(rows,"real");
  const title=(loan?t("ارزش واقعی اقساط","Real installments"):t("ارزش پول در ماه‌های پس از شروع","Real cash after the base month"))+" · "+toman;
  html.push(card(title, tiles([[t("کمترین","Minimum"),stats.min.real,rowName(stats.min)],[t("میانگین","Mean"),stats.mean,n(stats.count)+t(" ماه"," months")],[t("بیشترین","Maximum"),stats.max.real,rowName(stats.max)]])+
    (loan?"<p>"+t("مجموع اقساط این بازه","Payments in this period")+" · "+t("اسمی ","Nominal ")+n(result.nominalTotal)+" · "+t("واقعی ","Real ")+n(stats.sum)+" "+toman+"</p>":"")+
    table(title,[t("ماه","Month"),t("اسمی","Nominal"),t("به قیمت مبنا","Base prices"),t("افت قدرت خرید","Loss")],
      rows.map(row=>[rowName(row),n(result.payment??result.amount),n(row.real)+
        `<progress class="amount-bar" aria-label="${rowName(row)}" value="${row.real}" max="${Math.max(stats.max.real,result.payment??result.amount)}"></progress>`,percent(row.lossPct,lang)]))));
  if (r) {
    const title=t("افت قدرت خرید مبلغ اولیه در برابر خوراکی‌ها","Initial cash lost against food prices")+" · "+toman;
    html.push(card(title,tiles([[t("کمترین","Minimum"),r.min.loss,foods[r.min.id][lang]],[t("میانگین ساده","Simple mean"),r.mean,n(r.count)+t(" قلم"," foods")],[t("بیشترین","Maximum"),r.max.loss,foods[r.max.id][lang]]])+
      "<p>"+t("عدد منفی یعنی قدرت خرید افزایش یافته است.","A negative loss indicates a gain.")+"</p>"+
      table(title,[t("قلم","Food"),t("ارزش واقعی","Real value"),t("افت","Loss"),t("درصد افت","Loss %")],
        items.map(x=>[foods[x.id][lang],n(x.real),n(x.loss),percent(x.lossPct,lang)]))+
      (result.usd?"<p>"+t("ارزش معادل بر مبنای میانگین دلار آزاد، جدا از خوراکی‌ها ","Equivalent using monthly mean USD separately ")+n(result.usd.real)+" "+toman+"</p>":"")));
  } else if(!simulation) html.push(card(t("مقایسهٔ خوراکی‌ها","Food comparison"),"<p>"+t("برای هر دو ماه قیمت قابل مقایسه نداریم.","No paired prices for these months.")+"</p>"));
  if (!simulation) {
    const sources=[...result.sources];
    if(r || basis==="basket")sources.push(foodSources(food)[1]);
    if(result.usd)sources.push(foodSources(food)[3]);
    html.push(card(t("منابع محاسبه","Sources"),'<footer class="source-links">'+sources.map(x=>
      `<a href="${escape(x.url)}">${escape(x.name)}</a>`).join(" · ")+"</footer>"));
  }
  output.innerHTML=html.join("");
 } catch (error) {
  const messages={
   months:t("پایان باید بعد از شروع باشد. تعداد ماه از ۱ تا ۳۶۰ است.","End must follow start. Use 1–360 months."),
   coverage:t("برای این بازه دادهٔ کافی ثبت نشده است.","Missing levels for this period."),
   rate:t("نرخ تورم خارج از محدوده است.","Inflation assumption is out of range."),
  };
  output.innerHTML=card(t("بررسی ورودی","Check the inputs"),"<p>"+(messages[error.message]??t("مبلغ مثبت و مقادیر عددی معتبر وارد کنید.","Enter positive amounts and valid numbers."))+"</p>");
 }
}
form.addEventListener("submit",e=>{e.preventDefault();render();});
form.addEventListener("input",()=>{edited=true;});
form.addEventListener("change",e=>{if(e.target.name==="basis") dates(true);render();});
dates();
render();
async function update() {
 const [c,e]=await Promise.all([publicJson("/official-cpi.json").catch(()=>null),publicJson("/api/economy").catch(()=>null)]);
 if(c) history=nationalHistory(c);
 if(e?.food?.observations?.length)food=e.food;
 status.textContent=c&&e?t("آرشیو عمومی متصل است. ماه پایان را بررسی کنید.","Public archive connected. Check the ending month."):
  t("ارتباط ناقص است. بخشی از داده‌ها از نسخهٔ ذخیره‌شده است.","Partial connection. Some data uses a saved copy.");
 dates(edited);render();
}
update();
setInterval(()=>{if(!document.hidden)update();},600000);
