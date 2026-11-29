"use strict";

const words = {
  en: {
    skip:"Skip to content", overview:"Overview", markets:"Markets", timeline:"Timeline", sources:"Sources",
    owner:"Owner tools", workspace:"Intelligence workspace", brief:"Economic briefing",
    description:"Follow price movements, inflation and dated developments with their original sources.",
    asof:"Data view as of", brent:"Europe Brent spot", usdBarrel:"USD per barrel", cpi:"Iran annual consumer inflation",
    cpiLabel:"Percent · World Bank comparison", events:"Documented developments", eventsLabel:"Events with source evidence",
    eventsNote:"Publication and effective dates are recorded separately.", chartTitle:"Brent price history",
    chartSubtitle:"Daily EIA observations distributed by FRED", period:"Date range", date:"Date",
    tableLabel:"View price observations", timelineSub:"Events with linked publisher evidence", sourcesSub:"Origins and coverage",
    sourceOil:"Europe Brent Spot Price FOB", sourceWdi:"Annual CPI inflation, comparative series",
    availability:"Official domestic CPI remains pending verification from the original release.",
    ownerIntro:"Compare purchasing power and essential spending coverage after a one-time purchase.",
    scenario:"Purchasing power scenario", privateNote:"Values are processed for this calculation and are never saved. Use your own inflation assumption.",
    amount:"Available cash (toman)", inflation:"Assumed inflation (%)", expenses:"Monthly essentials (toman)",
    upfront:"One-time purchase cost (toman)", calculate:"Calculate scenarios", unavailable:"No verified data in this view.",
    error:"The requested data is unavailable. Refresh to try again.", missing:"Non-observation", latest:"Latest observation",
    daysOld:"days since period end", chartCount:"valued observations", allEvents:"Show all events", fewerEvents:"Show fewer events",
    invalid:"Enter valid nonnegative amounts. The cost may not exceed the balance.", submitting:"Calculating…",
    research:"Research evidence", researchIntro:"Search local bibliography and dated events in Persian or English.",
    query:"Search term", search:"Search", noMatches:"No matching evidence.", searching:"Searching…",
    forecast:"Forecast ledger", forecastIntro:"Point forecasts issued before their target and available outcome scores.",
    noForecasts:"No forecasts have been issued in this database.", awaitingOutcome:"Outcome pending", scored:"Outcome recorded",
    balance_after_cost:"Nominal balance after purchase (toman)", real_balance_no_purchase:"Real balance without purchase (toman)",
    real_balance_after_cost:"Real balance after purchase (toman)", months_of_essentials_after_cost:"Months of expenses after purchase",
  },
  fa: {
    skip:"رفتن به محتوا", overview:"نمای کلی", markets:"بازارها", timeline:"خط زمانی", sources:"منابع",
    owner:"ابزارهای مالک", workspace:"محیط هوشمندی اقتصادی", brief:"مرور اقتصاد",
    description:"روند قیمت‌ها، تورم و رویدادهای تاریخ‌دار را همراه با منابع اصلی دنبال کنید.",
    asof:"زمان مشاهدهٔ داده‌ها", brent:"نفت برنت اروپا", usdBarrel:"دلار به ازای هر بشکه", cpi:"تورم سالانهٔ مصرف‌کننده در ایران",
    cpiLabel:"درصد · سری مقایسه‌ای بانک جهانی", events:"رویدادهای مستند", eventsLabel:"رویدادهای دارای مدرک",
    eventsNote:"تاریخ انتشار و زمان اثرگذاری جداگانه ثبت می‌شوند.", chartTitle:"تاریخچهٔ قیمت نفت برنت",
    chartSubtitle:"داده‌های روزانهٔ ادارهٔ اطلاعات انرژی آمریکا از طریق FRED", period:"بازهٔ زمانی", date:"تاریخ",
    tableLabel:"نمایش جدول قیمت‌ها", timelineSub:"رویدادها با پیوند به منابع", sourcesSub:"منشأ و پوشش داده",
    sourceOil:"قیمت نقدی نفت برنت اروپا", sourceWdi:"تورم سالانهٔ مصرف‌کننده، سری مقایسه‌ای",
    availability:"تأیید دادهٔ رسمی تورم داخلی به دریافت و بررسی انتشار اصلی وابسته است.",
    ownerIntro:"قدرت خرید و پوشش هزینه‌های ضروری را پس از یک خرید مقایسه کنید.",
    scenario:"سناریوی قدرت خرید", privateNote:"ورودی‌ها فقط برای محاسبه پردازش و ذخیره نمی‌شوند. فرض تورم را خودتان وارد کنید.",
    amount:"موجودی نقد (تومان)", inflation:"تورم فرضی (درصد)", expenses:"هزینهٔ ضروری ماهانه (تومان)",
    upfront:"هزینهٔ یک‌بارهٔ خرید (تومان)", calculate:"محاسبهٔ سناریوها", unavailable:"دادهٔ تأییدشده‌ای در این نما موجود نیست.",
    error:"داده در دسترس نیست. صفحه را دوباره بارگذاری کنید.", missing:"مشاهده‌ای ثبت نشده", latest:"آخرین مشاهده",
    daysOld:"روز از پایان دوره", chartCount:"مشاهدهٔ دارای مقدار", allEvents:"نمایش همهٔ رویدادها", fewerEvents:"نمایش رویدادهای کمتر",
    invalid:"مقادیر نامنفی وارد کنید. هزینه نمی‌تواند از موجودی بیشتر باشد.", submitting:"در حال محاسبه…",
    research:"شواهد پژوهشی", researchIntro:"کتاب‌شناسی و رویدادهای تاریخ‌دار را به فارسی یا انگلیسی جست‌وجو کنید.",
    query:"عبارت جست‌وجو", search:"جست‌وجو", noMatches:"شاهد مرتبط پیدا نشد.", searching:"در حال جست‌وجو…",
    forecast:"دفتر پیش‌بینی", forecastIntro:"پیش‌بینی‌های نقطه‌ای پیش از دورهٔ هدف و نتایج ارزیابی موجود.",
    noForecasts:"پیش‌بینی‌ای در این پایگاه ثبت نشده است.", awaitingOutcome:"در انتظار نتیجه", scored:"نتیجه ثبت شده است",
    balance_after_cost:"ماندهٔ اسمی پس از خرید (تومان)", real_balance_no_purchase:"ماندهٔ واقعی بدون خرید (تومان)",
    real_balance_after_cost:"ماندهٔ واقعی پس از خرید (تومان)", months_of_essentials_after_cost:"ماه‌های پوشش هزینه پس از خرید",
  }
};
const byId = id => document.getElementById(id);
const message = (id, value) => { byId(id).textContent = value; };
const locale = () => language === "fa" ? "fa-IR" : "en-US";
const tr = key => words[language][key];
let language = localStorage.getItem("iran-ekai-language") === "fa" ? "fa" : "en";
let overview;
let market;
let marketError = false;
let activeDays = "90";
let scenarioResult;
let researchResult;
let forecastResult;
let expanded = false;
let loading = 0;
const owner = location.pathname === "/owner";
const canvas = byId("price-chart");

function text(tag, value, cls) {
  const el = document.createElement(tag);
  el.textContent = value;
  if (cls) el.className = cls;
  return el;
}

function number(value, digits = 2) {
  return new Intl.NumberFormat(locale(), {maximumFractionDigits:digits}).format(Number(value));
}

function displayDate(value) {
  return new Intl.DateTimeFormat(locale(), {dateStyle:"medium", timeZone:"UTC"}).format(new Date(value));
}

function safeLink(raw, label) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const el = text("a", label);
    el.href = url.href;
    el.rel = "noreferrer";
    return el;
  } catch {
    return null;
  }
}

function renderOverview() {
  if (!overview || owner) return;
  message("asof", new Intl.DateTimeFormat(locale(), {dateStyle:"medium", timeStyle:"short", timeZone:"UTC"})
    .format(new Date(overview.as_of)) + " UTC");
  for (const [key, record] of [["brent",overview.brent], ["cpi",overview.wdi]]) {
    message(key + "-value", record ? number(record.value) : "—");
    message(key + "-age", record ? displayDate(record.period) + " · " + number(record.age_days,0) + " " + tr("daysOld") : tr("unavailable"));
  }
  message("event-count", number(overview.events.length,0));
  const items = overview.events.slice(0, expanded ? undefined : 5).map(event => {
    const item = text("li", "");
    const when = text("time", displayDate(event.date), "event-date");
    when.dateTime = event.date;
    const title = text("p", event.title, "event-title");
    if (event.language) title.lang = event.language;
    title.dir = "auto";
    const proof = text("div", "", "event-proof");
    for (const evidence of event.links) {
      const link = safeLink(evidence.url, evidence.name);
      if (link) proof.append(link);
    }
    item.append(when, title, proof);
    return item;
  });
  byId("events").replaceChildren(...items);
  let toggle = byId("all-events");
  if (overview.events.length > 5 && !toggle) {
    toggle = text("button", "", "primary");
    toggle.type = "button";
    toggle.id = "all-events";
    toggle.addEventListener("click", () => { expanded = !expanded; renderOverview(); });
    byId("events").after(toggle);
  }
  if (toggle) {
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.textContent = tr(expanded ? "fewerEvents" : "allEvents");
  }
}

function drawChart() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const density = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * density);
  canvas.height = Math.round(rect.height * density);
  const ctx = canvas.getContext("2d");
  ctx.scale(density,density);
  const points = market?.points || [];
  const values = points.filter(point => point.value !== null).map(point => Number(point.value));
  if (values.length < 2) return;
  const left = 64, right = rect.width - 12, top = 12, bottom = rect.height - 36;
  const lower = Math.floor(Math.min(...values)/5)*5;
  const upper = Math.max(lower+5, Math.ceil(Math.max(...values)/5)*5);
  const dates = points.map(point => Date.parse(point.period));
  const x = i => left + (dates[i]-dates[0])/(dates.at(-1)-dates[0])*(right-left);
  const y = value => bottom - (Number(value)-lower)/(upper-lower)*(bottom-top);
  ctx.font = '13px "Segoe UI", Tahoma, sans-serif';
  ctx.textAlign = "right";
  for (let i=0;i<=4;i++) {
    const tick = lower + (upper-lower)*i/4;
    const pos = y(tick);
    ctx.strokeStyle = "#dce8e2";
    ctx.beginPath(); ctx.moveTo(left,pos); ctx.lineTo(right,pos); ctx.stroke();
    ctx.fillStyle = "#51676a"; ctx.fillText(number(tick,1),left-10,pos+4);
  }
  ctx.textAlign = "left";
  ctx.fillText(displayDate(points[0].period),left,bottom+25);
  ctx.textAlign = "right";
  ctx.fillText(displayDate(points.at(-1).period),right,bottom+25);
  ctx.beginPath();
  let previous;
  points.forEach((point,i) => {
    if (point.value === null) { previous = undefined; return; }
    if (previous === undefined || dates[i] - previous > 3*86400000) ctx.moveTo(x(i),y(point.value));
    else ctx.lineTo(x(i),y(point.value));
    previous = dates[i];
  });
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#197d6b";
  ctx.stroke();
}

function renderMarket() {
  if (owner) return;
  const points = market?.points || [];
  const valid = points.filter(point => point.value !== null);
  message("chart-summary", valid.length ? number(valid.length,0) + " " + tr("chartCount") + " · " +
    tr("latest") + " " + displayDate(valid.at(-1).period) + " · " + number(valid.at(-1).value) + " " + tr("usdBarrel")
    : tr(marketError ? "error" : "unavailable"));
  byId("series").replaceChildren(...points.slice().reverse().map(point => {
    const row = text("tr","");
    row.append(text("td",displayDate(point.period)),text("td",point.value === null ? tr("missing") : number(point.value)));
    return row;
  }));
  drawChart();
}

function renderScenario() {
  const output = byId("scenario-result");
  if (!scenarioResult) {
    output.hidden = true;
    output.replaceChildren();
    return;
  }
  const rows = Object.keys(scenarioResult).filter(key => Object.prototype.hasOwnProperty.call(words.en,key));
  output.replaceChildren(...rows.flatMap(key => [text("dt",tr(key)),
    text("dd",scenarioResult[key] === null ? "—" : number(scenarioResult[key]))]));
  output.hidden = false;
}

function renderOwnerEvidence() {
  if (!owner) return;
  if (researchResult) {
    message("research-status", researchResult.results.length ? "" : tr("noMatches"));
    byId("research-results").replaceChildren(...researchResult.results.map(result => {
      const entry = text("li","");
      const title = text("p",result.title,"event-title");
      title.dir = "auto";
      entry.append(title);
      const origin = safeLink(result.url,result.id);
      if (origin) entry.append(origin);
      for (const citation of result.citations || []) {
        const link = safeLink(citation.url,citation.publisher || citation.url);
        if (link) entry.append(text("span"," "),link);
      }
      return entry;
    }));
  }
  if (forecastResult) {
    message("forecast-status",forecastResult.records.length ? "" : tr("noForecasts"));
    byId("forecast-results").replaceChildren(...forecastResult.records.map(entry => {
      const {forecast, evaluation} = entry;
      const node = text("li","");
      node.append(text("p",displayDate(forecast.target) + " · " + forecast.series,"event-title"),
        text("p",forecast.model + " · " + number(forecast.point) + " " + forecast.unit),
        text("p",tr(evaluation ? "scored" : "awaitingOutcome"),"event-date"));
      const link = safeLink(forecast.input?.url, forecast.input?.url);
      if (link) node.append(link);
      return node;
    }));
  }
}

function localize() {
  document.documentElement.lang = language;
  document.documentElement.dir = language === "fa" ? "rtl" : "ltr";
  const toggle = byId("language");
  toggle.lang = language === "fa" ? "en" : "fa";
  toggle.textContent = language === "fa" ? "English" : "فارسی";
  for (const el of document.querySelectorAll("[data-i]")) el.textContent = tr(el.dataset.i);
  renderOverview();
  renderMarket();
  renderScenario();
  renderOwnerEvidence();
}

async function get(path, options) {
  const response = await fetch(path,options);
  if (!response.ok) throw new Error("request failed");
  return response.json();
}

async function loadMarket(days) {
  const call = ++loading;
  activeDays = days;
  for (const el of document.querySelectorAll("[data-days]")) el.setAttribute("aria-pressed", String(el.dataset.days === days));
  try {
    const received = await get("/api/market?days=" + days);
    if (call !== loading) return;
    marketError = false;
    market = received;
  } catch {
    if (call !== loading) return;
    marketError = true;
    market = null;
  }
  renderMarket();
}

function normalizeNumber(value) {
  return value.trim().replace(/[۰-۹٠-٩]/g, match => String(match.charCodeAt(0) % 16))
    .replace("٫",".");
}

byId("language").addEventListener("click", () => {
  language = language === "fa" ? "en" : "fa";
  localStorage.setItem("iran-ekai-language",language);
  localize();
});

function currentNavigation() {
  const current = owner ? "/owner" : "/" + (location.hash || "#overview");
  for (const link of document.querySelectorAll("nav a")) {
    if (link.getAttribute("href") === current) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  }
}
addEventListener("hashchange", currentNavigation);
currentNavigation();
localize();

if (owner) {
  byId("public").hidden = true;
  byId("owner-view").hidden = false;
  byId("owner-nav").hidden = false;
  get("/api/owner/forecasts").then(data => {
    forecastResult = data;
    renderOwnerEvidence();
  }).catch(() => message("forecast-status",tr("error")));
  byId("research-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button");
    button.disabled = true;
    researchResult = null;
    byId("research-results").replaceChildren();
    message("research-status",tr("searching"));
    try {
      researchResult = await get("/api/owner/research",{
        method:"POST", headers:{"Content-Type":"application/json","X-IRAN-EKAI-Request":"owner"},
        body:JSON.stringify({query:new FormData(form).get("query")}),
      });
      renderOwnerEvidence();
    } catch {
      message("research-status",tr("error"));
    } finally {
      button.disabled = false;
    }
  });
  byId("scenario-form").addEventListener("submit", async event => {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button");
    button.disabled = true;
    message("calculation-status",tr("submitting"));
    scenarioResult = null;
    renderScenario();
    const body = Object.fromEntries([...new FormData(event.currentTarget)].map(([key,value]) => [key,normalizeNumber(value)]));
    try {
      scenarioResult = await get("/api/owner/scenario",{
        method:"POST", headers:{"Content-Type":"application/json","X-IRAN-EKAI-Request":"owner"}, body:JSON.stringify(body)
      });
      message("calculation-status","");
    } catch {
      message("calculation-status",tr("invalid"));
    } finally {
      button.disabled = false;
      renderScenario();
    }
  });
} else {
  Promise.resolve(get("/api/overview")).then(data => {
    overview = data;
    byId("owner-nav").hidden = !data.owner_tools_enabled;
    renderOverview();
  }).catch(() => {
    const notice = byId("notice");
    notice.hidden = false;
    notice.textContent = tr("error");
  });
  for (const button of document.querySelectorAll("[data-days]")) button.addEventListener("click",() => loadMarket(button.dataset.days));
  new ResizeObserver(() => drawChart()).observe(canvas);
  loadMarket(activeDays);
}
