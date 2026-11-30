import { conditionalPurchasingPower } from "./prediction-core.mjs";
export function predictionPanel(fa) {
  return `<article id="predictions" class="panel data-panel"><h2>${fa?"پیش‌بینی چندافقی":"Multi-horizon forecasts"}</h2>
  <label>${fa?"بازار":"Market"} <select id="prediction-market"><option value="usd">${fa?"دلار آمریکا":"US dollar"}</option>
  <option value="usdt">${fa?"تتر":"Tether"}</option><option value="gold-18k">${fa?"هر گرم طلای ۱۸ عیار":"18K gold per gram"}</option></select></label>
  <button id="prediction-update" type="button">${fa?"ثبت پیش‌بینی روز":"Issue daily forecasts"}</button>
  <p id="prediction-status" role="status"></p><div id="prediction-output"></div>
  <details><summary>${fa?"دفتر پیش‌بینی‌ها":"Forecast ledger"}</summary><a href="/api/predictions" download="LIVE_FORECAST_LEDGER.json">${fa?"دریافت تازه‌ترین سوابق":"Download recent records"}</a></details>
  <details><summary>${fa?"مقایسهٔ سناریوهای قدرت خرید":"Purchasing-power scenarios"}</summary>
    <form id="macro-comparison"><label>${fa?"مبلغ اسمی (تومان)":"Nominal amount (toman)"}<input name="principal" inputmode="decimal" required></label>
    <label>${fa?"تورم سالانه در سناریوی اول (درصد)":"Annual inflation in first scenario (%)"}<input name="first" inputmode="decimal" required></label>
    <label>${fa?"تورم سالانه در سناریوی دوم (درصد)":"Annual inflation in second scenario (%)"}<input name="second" inputmode="decimal" required></label>
    <label>${fa?"افق (ماه)":"Horizon (months)"}<select name="months">${[3,6,12,24].map(n=>`<option value="${n}">${new Intl.NumberFormat(fa?"fa":"en").format(n)}</option>`).join("")}</select></label>
    <button type="submit">${fa?"مقایسه":"Compare"}</button></form><p role="status" id="macro-result"></p></details></article>`;
}

export const predictionClient = String.raw`
(() => {
  const fa=document.documentElement.lang==="fa";
  const market=document.querySelector("#prediction-market");
  const update=document.querySelector("#prediction-update");
  const output=document.querySelector("#prediction-output");
  const status=document.querySelector("#prediction-status");
  const fmt=new Intl.NumberFormat(fa?"fa":"en",{maximumFractionDigits:1});
  let book;
  function chart(rows) {
    const ns="http://www.w3.org/2000/svg";
    const svg=document.createElementNS(ns,"svg");
    svg.setAttribute("viewBox","0 0 400 130");
    svg.setAttribute("role","img");
    svg.setAttribute("aria-label",fa?"مسیر پیش‌بینی و دامنهٔ تجربی ۸۰ درصد":"Forecast path and nominal 80% empirical band");
    const shape=(tag,attrs)=>{ const n=document.createElementNS(ns,tag); for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,v); svg.append(n); };
    const low=Math.min(...rows.flatMap(r=>[r.point,r.intervals[80][0]]));
    const high=Math.max(...rows.flatMap(r=>[r.point,r.intervals[80][1]]));
    const coords=(r,v)=>(10+(r.horizon_days-1)*380/29)+","+(115-(v-low)*100/(high-low||1));
    const upper=rows.map(r=>coords(r,r.intervals[80][1]));
    const lower=[...rows].reverse().map(r=>coords(r,r.intervals[80][0]));
    shape("polygon",{points:[...upper,...lower].join(" "),class:"chart-fill"});
    shape("polyline",{points:rows.map(r=>coords(r,r.point)).join(" "),class:"chart-line"});
    const fig=element("figure",""); fig.className="history-chart"; fig.append(svg); return fig;
  }
  function render(){
    output.replaceChildren();
    const selected=market.value;
    const issues=(book?.issues??[]).filter(r=>r.target===selected).sort((a,b)=>b.issued_at.localeCompare(a.issued_at));
    const latest=issues[0]?.issued_at;
    const rows=issues.filter(r=>r.issued_at===latest).sort((a,b)=>a.horizon_days-b.horizon_days);
    if(!rows.length){status.textContent=fa?"پیش‌بینی ثبت‌شده‌ای وجود ندارد.":"No issued forecasts.";return;}
    const fresh=latest.slice(0,10)===book.as_of.slice(0,10);
    status.textContent=(fresh?(fa?"ثبت امروز":"Issued today"):(fa?"آخرین ثبت بایگانی‌شده":"Archived issue"))+" · "+latest;
    const summary=element("p",(fa?"میانگین روزانهٔ اعلامی، تومان · رژیم نوسان ":"Indicative daily mean, toman · volatility regime ")+(rows[0].regime==="higher"?(fa?"بالاتر":"higher"):(fa?"پایین‌تر":"lower")));
    const wrapper=element("div",""); wrapper.className="market-values";wrapper.tabIndex=0;
    const table=element("table","");
    const head=table.createTHead().insertRow();
    for(const label of (fa?["روز","تاریخ هدف UTC","برآورد","دامنهٔ تجربی ۸۰٪","پوشش تاریخی","خطای مدل / مبنا"]:["Days","UTC target","Estimate","Nominal 80% band","Holdout coverage","Model / baseline MAE"])) head.append(element("th",label));
    for(const r of rows){
      const row=table.insertRow();
      for(const v of [fmt.format(r.horizon_days),r.target_day,fmt.format(r.point),r.intervals[80].map(v=>fmt.format(v)).join(" – "),fmt.format(r.performance.coverage[80]*100)+"%",[r.performance.mae.ensemble,r.performance.mae.persistence].map(v=>fmt.format(v)).join(" / ")])row.append(element("td",v));
    }
    wrapper.append(table);
    const info=element("p",fa?"دامنه‌ها از خطاهای تاریخی محاسبه شده‌اند. تغییر روش منبع، وضعیت معاملات یا رفتار بازار می‌تواند پیش‌بینی را بی‌اعتبار کند.":"Bands use historical errors. A change in the source method, trading status or market behavior can invalidate an issue.");
    const src=element("a","NerkhAra"); src.href=rows[0].evidence.url;
    output.append(summary,chart(rows),wrapper,info,src);
    const scores=book.scores.filter(r=>r.target===selected && r.status==="scored");
    if(scores.length){
      const details=element("details",""); details.append(element("summary",fa?"پیش‌بینی و نتیجهٔ واقعی":"Predictions and outcomes"));
      for(const s of scores)details.append(element("p",s.target_day+" · "+fmt.format(s.point)+" → "+fmt.format(s.actual)));
      output.append(details);
    }
  }
  const compareScenario=${conditionalPurchasingPower.toString()};
  document.getElementById("macro-comparison").addEventListener("submit",event=>{
    event.preventDefault();
    const inputs=new FormData(event.currentTarget);
    const parse=name=>Number(String(inputs.get(name)).replace(/[۰-۹٠-٩]/g,c=>String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(c)%10)).replace(/[٬,]/g,"").replace(/٫/g,"."));
    const field=document.getElementById("macro-result");
    try{
      const rows=compareScenario(parse("principal"),[parse("first"),parse("second")],parse("months")/12);
      field.textContent=(fa?"قدرت خرید به تومان امروز":"Purchasing power in today's toman")+" · "+rows.map(r=>fmt.format(r.annual_inflation_percent)+"% → "+fmt.format(r.purchasing_power)).join(" / ");
    }catch{field.textContent=t.inputError;}
  });
  const reload=async()=>{book=await json("/api/predictions");render();};
  market.addEventListener("change",render);
  update.addEventListener("click",async()=>{
    update.disabled=true;
    status.textContent=fa?"در حال دریافت داده…":"Checking source…";
    try{const state=await json("/api/predictions",{target:market.value});await reload();if(state.status!=="issued")status.textContent=fa?"دادهٔ کافی و تازه برای صدور موجود نیست.":"Fresh eligible data unavailable.";}
    catch{status.textContent=t.unavailable;}finally{update.disabled=false;}
  });
  reload().catch(()=>status.textContent=t.unavailable);
})();
`;
