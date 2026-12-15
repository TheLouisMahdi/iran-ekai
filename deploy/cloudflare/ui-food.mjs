import { foods, packaged } from "./food-catalog.mjs";
import { basket, foodSources, compare, core, monthName, number, percent, unit } from "./food.mjs";
import seed from "./food-release.mjs";
import { escape, tableRegion } from "./ui-table.mjs";
import { historyChart } from "./ui-chart.mjs";

function table(title, headings, rows) {
  return tableRegion(title, `<table><thead><tr>${headings.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.join("")}</tbody></table>`);
}

export function foodPanel(lang,release=seed) {
  const {observations}=release;
  const citations=foodSources(release);
  const fa = lang === "fa";
  const t = (a,b) => fa ? a : b;
  const title = t("خوراکی‌های خانوار", "Household groceries");
  const money = t("تومان","tomans");
  const num = n => `<bdi>${number(n,lang)}</bdi>`;
  const pct = n => `<bdi dir="ltr">${percent(n,lang)}</bdi>`;
  const month = p => monthName(p,lang);
  const timeline = observations.map(({period})=>compare(period,undefined,observations));
  const panels = timeline.map(({to,from,cost,growth,usd,gap,prices,yoy,contributions},i)=>{
    const leader = contributions[0];
    const summary = [
      [t("سبد ثابت ۷ قلمی","Fixed 7-item basket"),cost == null ? "—" : num(cost)+" "+money],
      [t("تغییر هزینه","Cost change"),pct(growth)],
      [t("تغییر میانگین دلار","Mean USD change"),pct(usd)],
      [t("اختلاف (واحد درصد)","Gap (pp)"),gap == null ? "—" : `<bdi dir="ltr">${number(gap,lang,2)}</bdi>`],
    ];
    const rows = Object.entries(prices).map(([id,p])=>`<tr>
      <th scope="row">${foods[id][lang]} ${foods[id].qty ? '<span aria-hidden="true">●</span>' : ""}</th>
      <td>${unit(id,lang)}</td><td>${num(p.was)}</td><td class="table-price">${num(p.now)}</td><td>${pct(p.change)}</td></tr>`);
    const annual = t("کالاهای بسته‌بندی‌شده","Packaged foods");
    const annualRows = Object.entries(packaged).map(([id,item])=>
      `<tr><th scope="row">${item[lang]}</th><td>${pct(yoy[id])}</td></tr>`);
    return `<div data-food-period="${to}"${i===timeline.length-1 ? "" : " hidden"}>
      <dl class="food-stats">${summary.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
      ${leader?.toman > 0 ? `<p>${t("بیشترین سهم در افزایش هزینه", "Largest upward contribution")} · ${foods[leader.id][lang]} · ${num(leader.toman)} ${money}</p>` : ""}
      ${table(title,[t("کالا","Item"),t("واحد","Unit"),month(from),month(to),t("تغییر ماهانه","MoM")],rows)}
      <details><summary>${annual} · ${t("تغییر نسبت به ماه مشابه سال قبل","Change from the same month last year")}</summary>
      ${table(annual,[t("گروه کالا","Category"),month(to)],annualRows)}
      <p>${t("درصد تغییر گروه کالا در گزارش است. قیمت یک برند یا فروشگاه خاص در دسترس نیست.","These are category changes. Individual brand and store prices are unavailable.")}</p></details>
    </div>`;
  });
  const points = timeline.map(({cost,to},x)=>({value:cost,x,label:month(to)}));
  const history = t("هزینهٔ سبد و میانگین دلار","Basket cost and mean USD");
  const historyRows = observations.map(row=>`<tr><th scope="row">${month(row.period)}</th>
    <td>${num(basket(row.prices))}</td><td>${num(row.usd?.mean)}</td></tr>`);
  return `<section class="food-panel" data-food aria-labelledby="food-title">
    <div class="food-heading"><h3 id="food-title">${title}</h3>
    <label>${t("ماه گزارش","Report month")} <select data-food-month>
    ${timeline.slice().reverse().map(({to})=>`<option value="${to}">${month(to)}</option>`).join("")}</select></label></div>
    <p>${t("میانگین شهری ایران · تومان · آرشیو ماهانهٔ فکت‌نامه به نقل از مرکز آمار", "Urban Iran · tomans · monthly archive from Factnameh using SCI data")}</p>
    ${panels.join("")}
    <p>${t("● در سبد آزمایشی است. این سبد شاخص رسمی تورم نیست. خط تیره یعنی دادهٔ کافی یا سازگار نداریم.", "● In the experimental basket. This measure is separate from CPI. Dashes mark missing or inconsistent data.")}</p>
    <details><summary>${history} · ${t("روند و روش محاسبه","History and method")}</summary>
    ${historyChart(points,lang,t("هزینهٔ سبد","Basket cost"),money)}
    ${table(history,[t("ماه","Month"),t("سبد (تومان)","Basket (tomans)"),t("دلار (تومان)","USD (tomans)")],historyRows)}
    <p>${t("مقدار ثابت هر قلم بر حسب واحد جدول", "Fixed amounts in the table’s units")} · ${core.map(id=>foods[id][lang]+" × "+number(foods[id].qty,lang,1)).join(fa?"، ":", ")}</p>
    <p>${t("هزینه از جمع قیمت هر قلم ضرب در مقدار ثابت آن به دست می‌آید. اختلاف برابر تغییر درصدی سبد منهای تغییر درصدی میانگین روزانهٔ دلار آزاد در همان دو ماه است. این مقایسه علت تغییر قیمت‌ها را مشخص نمی‌کند.", "Cost sums unit prices times fixed quantities. The gap subtracts the change in mean daily indicative USD from the basket change over the same months. This comparison cannot establish causality.")}</p>
    </details><footer class="source-links">${citations.map(({url},i)=>`<a href="${escape(url)}">${(fa?["گزارش فکت‌نامه","قیمت‌ها","تغییر سالانه","نرخ‌آرا"]:["Factnameh","Prices","YoY rates","NerkhAra"])[i]}</a>`).join("")}</footer>
  </section>`;
}
