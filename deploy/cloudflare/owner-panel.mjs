import { predictionPanel, predictionClient } from "./prediction-view.mjs";
import { escape, shell } from "./ui-shell.mjs";
import events from "../../data/phase02/iran-events.json" with { type: "json" };
import { mechanisms } from "./agent-tools.mjs";
import { httpsUrl } from "./research-search.mjs";

const copy = {
  en: { title: "Owner workspace", research: "Research", forecast: "Forecast lab",
    profile: "Financial profile", income: "Monthly income (toman)", essentials: "Essential monthly expenses (toman)",
    savings: "Liquid savings (toman)", obligations: "Near-term obligations (toman)", horizon: "Goal horizon (months)",
    risk: "Risk tolerance", low: "Low", medium: "Medium", high: "High", save: "Save profile", clear: "Clear profile",
    clearConfirm: "Clear the saved financial profile?", assumption: "Assumed annual inflation (%)", calculate: "Run scenario",
    scenario: "Liquidity and purchasing power scenario", saved: "Profile saved.", cleared: "Profile cleared.",
    profileNote: "This workspace stores your profile in private Cloudflare storage. Calculations run here. The model does not receive your profile.",
    forecastNote: "Next-day USD estimates compare the previous Tehran evening price with a recent-drift candidate. Historical bands are empirical and uncalibrated.",
    unavailable: "This information is unavailable.", noResearch: "No research report yet.", noForecast: "No forecasts yet.",
    researchFailed: "Research attempt unavailable", profileRequired: "Save a profile first.",
    inputError: "Check the values and try again.", asOf: "Issued", target: "Target date", point: "Forecast (toman)",
    actual: "Observed (toman)", error: "Absolute error", interval: "Historical band", pending: "Pending", missing: "Missing observation",
    metrics: "Scored forecasts", mae: "Mean absolute error", mape: "Mean absolute percentage error", coverage: "Band coverage",
    method: "Method", persistence_v1: "Last price", median_drift_7_v1: "Recent median drift", paired: "Comparison uses common scored dates.",
    operations: "System and alerts", quota: "Inference turns used today (UTC)", researchLatest: "Last research attempt", alertsLatest: "Last alert check",
    noAlerts: "No active alerts at the last check.", active: "Open", resolved: "Resolved", starts: "Start public research",
    running: "Research is running…", already_attempted: "Today’s research attempt is already recorded.",
    busy: "Another inference run is active.", daily_budget_exhausted: "Today’s inference budget has been used.",
    domestic_quotes: "Domestic exchange quote is missing, stale or unavailable", world_gold: "World gold reference is missing, stale or unavailable",
    cpi_original: "Direct Statistical Center of Iran CPI check failed",
    knowledge: "Economic knowledge", timeline: "Event timeline", announced: "Announced", effective: "Effective",
    planned: "Planned", contrary: "Conflicting evidence", hypothesis: "Alternative hypothesis", test: "Evidence to compare",
    proposals: "Engineering proposals", accepted: "Accepted for review", deferred: "Deferred",
    acceptProposal: "Accept for engineering review", deferProposal: "Defer",
    verify_market_feed_and_freshness: "Inspect the domestic quote source and test freshness before changing its collector.",
    verify_gold_reference_and_freshness: "Verify the gold reference origin and test timestamp handling before changing its collector.",
    verify_sci_original_transport_and_republication: "Reproduce the official SCI retrieval failure and verify secondary attribution before changing its collector.",
    cash_flow_now: "Monthly surplus or deficit (toman)", available_after_obligations: "Liquidity after obligations (toman)",
    essential_months_covered_now: "Months of essential expenses covered now",
    real_value_of_current_liquidity_at_horizon: "Purchasing power of current liquidity at the goal date (today’s toman)",
    monthly_essentials_at_horizon: "Estimated monthly essentials at the goal date (toman)",
    target_liquidity: "Scenario reserve target (toman)", liquidity_gap: "Reserve shortfall (toman)",
    stabilize_cash_flow: "Close the gap between income and essential expenses before committing liquidity to longer-term goals.",
    build_liquidity: "Build a liquid reserve toward the scenario target before locking up funds for the goal.",
    review_goal_scenarios: "Liquidity meets this scenario’s reserve target. Compare a higher-inflation case before planning commitments." },
  fa: { title: "فضای کار مالک", research: "پژوهش", forecast: "آزمایشگاه پیش‌بینی",
    profile: "نمایهٔ مالی", income: "درآمد ماهانه (تومان)", essentials: "مخارج ضروری ماهانه (تومان)", savings: "پس‌انداز نقدشونده (تومان)",
    obligations: "تعهدات نزدیک (تومان)", horizon: "افق هدف (ماه)", risk: "تحمل ریسک", low: "کم", medium: "متوسط", high: "زیاد",
    save: "ذخیرهٔ نمایه", clear: "پاک کردن نمایه", clearConfirm: "نمایهٔ مالی ذخیره‌شده پاک شود؟",
    assumption: "تورم سالانهٔ فرضی (درصد)", calculate: "اجرای سناریو", scenario: "سناریوی نقدینگی و قدرت خرید",
    saved: "نمایه ذخیره شد.", cleared: "نمایه پاک شد.",
    profileNote: "نمایه در حافظهٔ خصوصی Cloudflare ذخیره می‌شود. محاسبه همین‌جا انجام می‌شود و مدل به نمایه دسترسی ندارد.",
    forecastNote: "برای برآورد دلار روز بعد، قیمت عصر تهران با روش میانهٔ تغییرات اخیر مقایسه می‌شود. دامنه‌های تاریخی تجربی‌اند و هنوز کالیبره نشده‌اند.",
    unavailable: "این اطلاعات در دسترس نیست.", noResearch: "هنوز گزارش پژوهشی ثبت نشده است.", noForecast: "هنوز پیش‌بینی ثبت نشده است.",
    researchFailed: "پژوهش به نتیجه نرسید", profileRequired: "ابتدا نمایه را ذخیره کن.", inputError: "مقادیر را بررسی کن و دوباره تلاش کن.",
    asOf: "زمان ثبت", target: "روز هدف", point: "پیش‌بینی (تومان)", actual: "مشاهده (تومان)", error: "خطای مطلق",
    interval: "دامنهٔ تاریخی", pending: "در انتظار", missing: "مشاهده موجود نیست", metrics: "پیش‌بینی‌های ارزیابی‌شده",
    mae: "میانگین خطای مطلق", mape: "میانگین درصد خطای مطلق", coverage: "پوشش دامنه",
    method: "روش", persistence_v1: "آخرین قیمت", median_drift_7_v1: "میانهٔ تغییرات اخیر", paired: "مقایسه بر پایهٔ روزهای مشترک ارزیابی‌شده است.",
    operations: "سامانه و هشدارها", quota: "نوبت‌های مصرف‌شدهٔ مدل در روز UTC", researchLatest: "آخرین تلاش پژوهشی", alertsLatest: "آخرین بررسی هشدار",
    noAlerts: "در آخرین بررسی هشدار فعالی ثبت نشد.", active: "فعال", resolved: "رفع شد", starts: "شروع پژوهش منابع عمومی",
    running: "در حال پژوهش…", already_attempted: "تلاش پژوهشی امروز ثبت شده است.", busy: "مدل مشغول اجرای درخواست دیگری است.",
    daily_budget_exhausted: "سهمیهٔ امروز مدل تمام شده است.", domestic_quotes: "دادهٔ بازار ارز داخلی کهنه یا در دسترس نیست",
    world_gold: "مرجع طلای جهانی کهنه یا در دسترس نیست", cpi_original: "دریافت مستقیم تورم مرکز آمار ناموفق بود",
    knowledge: "دانش اقتصادی", timeline: "خط زمانی رویدادها", announced: "اعلام", effective: "اجرا",
    planned: "برنامهٔ اعلام‌شده", contrary: "شواهد متعارض", hypothesis: "فرضیهٔ رقیب", test: "شواهد لازم برای مقایسه",
    proposals: "پیشنهادهای بهبود", accepted: "پذیرفته برای بررسی", deferred: "به تعویق افتاد",
    acceptProposal: "پذیرش برای بررسی فنی", deferProposal: "تعویق",
    verify_market_feed_and_freshness: "پیش از تغییر گردآورنده، منبع نرخ داخلی و تازگی داده را بررسی کن.",
    verify_gold_reference_and_freshness: "پیش از تغییر گردآورندهٔ طلا، منشأ مرجع و زمان ثبت را آزمون کن.",
    verify_sci_original_transport_and_republication: "پیش از تغییر گردآورندهٔ تورم، خطای دریافت مستقیم و انتساب بازنشر را بررسی کن.",
    cash_flow_now: "مازاد یا کسری ماهانه (تومان)", available_after_obligations: "نقدینگی بعد از تعهدات (تومان)",
    essential_months_covered_now: "تعداد ماه‌های قابل پوشش با نقدینگی فعلی",
    real_value_of_current_liquidity_at_horizon: "قدرت خرید نقدینگی فعلی در افق هدف (تومان امروز)",
    monthly_essentials_at_horizon: "برآورد مخارج ضروری ماهانه در افق هدف (تومان)",
    target_liquidity: "ذخیرهٔ هدف سناریو (تومان)", liquidity_gap: "کسری ذخیره (تومان)",
    stabilize_cash_flow: "پیش از تعهد بلندمدت، کسری بین درآمد و مخارج ضروری را کم کن.",
    build_liquidity: "پیش از کنار گذاشتن منابع برای هدف، ذخیرهٔ نقدشونده را به مقدار هدف این سناریو نزدیک کن.",
    review_goal_scenarios: "نقدینگی فعلی ذخیرهٔ هدف این سناریو را پوشش می‌دهد. پیش از تعهد، سناریوی تورم بالاتر را هم بررسی کن." },
};

const profileFields = { monthly_income: "income", monthly_essentials: "essentials", liquid_savings: "savings",
  obligations: "obligations", target_months: "horizon" };

function sourceLink(source) {
  const url = httpsUrl(source.url);
  const name = escape(source.publisher ?? source.name);
  return url ? `<a href="${escape(url.href)}">${name}</a>` : name;
}

function timeline(t) {
  const rows = [...events].sort((a, b) => String(b.announced_at ?? b.announced_date ?? "")
    .localeCompare(String(a.announced_at ?? a.announced_date ?? "")));
  return rows.map(row => `<details><summary lang="${escape(row.language)}" dir="auto">${escape(row.title)}</summary>
    <p>${t.announced} <bdi>${escape(row.announced_at ?? row.announced_date ?? "—")}</bdi> ·
    ${t.effective} <bdi>${escape(row.effective_at ?? row.effective_date ?? "—")}</bdi> ·
    ${t.planned} <bdi>${escape(row.scheduled_effective_at ?? "—")}</bdi></p>
    <p dir="auto">${escape(row.limitations)}</p><p>${row.supporting.map(sourceLink).join(" · ")}</p>
    ${row.contradictory.length ? `<p>${t.contrary} · ${row.contradictory.map(sourceLink).join(" · ")}</p>` : ""}</details>`).join("");
}

const mechanismFa = {
  cbi_remittance: {mechanism:"بانک مرکزی نرخ حواله را براساس معاملات روز کاری گذشته در تالار حوالهٔ مرکز مبادله منتشر می‌کند.",
    alternative:"زمان یا ترکیب معاملات می‌تواند بدون تغییر سیاست مداخله نرخ منتشرشده را تغییر دهد.",
    test:"روز معامله، بازار و واحد را همسان کن. پیش از نسبت دادن تغییر نرخ به مداخله، حجم معاملات و شواهد مستقل از اقدام بانک مرکزی را بررسی کن."},
  exchange_rate: { mechanism: "افت ارزش پول می‌تواند هزینهٔ واردات را بالا ببرد. شدت و زمان اثر به رژیم ارزی، قیمت‌گذاری و سیاست اقتصادی بستگی دارد.",
    alternative: "رشد نقدینگی یا یک شوک عرضهٔ مشترک می‌تواند تورم و نرخ ارز را هم‌زمان حرکت دهد.",
    test: "گروه‌های شاخص قیمت با میزان وابستگی متفاوت به واردات را در دوره‌های قابل مقایسه بررسی کن." },
  real_purchasing_power: { mechanism: "برای مقایسهٔ قدرت خرید، مبلغ اسمی را بر نسبت دو شاخص قیمت هم‌سنخ تقسیم کن.",
    alternative: "ترکیب هزینهٔ خانوار ممکن است با سبد شاخص کل فرق داشته باشد.",
    test: "گروه‌های مهم در هزینهٔ خانوار را در دوره‌های همسان با سبد ملی مقایسه کن." },
};

function knowledge(t, fa) {
  return Object.entries(mechanisms).map(([key, row]) => {
    const item = fa ? mechanismFa[key] : row;
    return `<details><summary>${escape(item.mechanism)}</summary><p>${t.hypothesis} · ${escape(item.alternative)}</p>
      <p>${t.test} · ${escape(item.test)}</p><p>${sourceLink(row)}</p></details>`;
  }).join("");
}

export function ownerPage(lang, researchEnabled) {
  const t = copy[lang];
  const fa = lang === "fa";
  return shell(lang, "workspace", t.title, `
    <div class="page-heading"><h1>${t.title}</h1></div>
  <nav class="subnav" aria-label="${t.title}"><a href="#research">${t.research}</a><a href="#forecasts">${t.forecast}</a>
  <a href="#profile">${t.profile}</a><a href="#operations">${t.operations}</a>
  <a href="#timeline">${t.timeline}</a><a href="#knowledge">${t.knowledge}</a></nav>
  <div class="owner-grid">${predictionPanel(fa)}<article id="research" class="panel data-panel"><h2>${t.research}</h2>${researchEnabled ? `<button id="run-research" type="button">${t.starts}</button>
  <p id="research-status" role="status"></p>` : ""}<div id="research-feed" aria-live="polite"></div></article>
  <article id="forecasts" class="panel data-panel"><h2>${t.forecast}</h2><p>${t.forecastNote}</p><div id="forecast-metrics"></div>
  <div class="market-values" id="forecast-rows"></div></article>
  <article id="profile" class="panel data-panel"><h2>${t.profile}</h2><p>${t.profileNote}</p>
  <form id="profile-form" autocomplete="off"><div class="profile-grid">${Object.entries(profileFields).map(([key, label]) =>
    `<label>${t[label]}<input name="${key}" inputmode="numeric" maxlength="22" required></label>`).join("")}
  <label>${t.risk}<select name="risk"><option value="low">${t.low}</option><option value="medium" selected>${t.medium}</option>
  <option value="high">${t.high}</option></select></label></div>
  <button type="submit">${t.save}</button> <button type="button" id="clear-profile">${t.clear}</button></form>
  <h3>${t.scenario}</h3><form id="scenario-form" autocomplete="off">
  <label>${t.assumption}<input name="inflation" inputmode="decimal" maxlength="9" required></label>
  <button type="button" id="use-cpi-reference">${fa?"استفاده از آخرین تورم دوازده‌ماههٔ مرکز آمار به‌عنوان فرض":"Use last official twelve-month inflation as the assumption"}</button>
  <span id="cpi-assumption-source"></span><button type="submit">${t.calculate}</button></form><p role="status" id="profile-status"></p><div id="scenario-output"></div></article>
  <article id="operations" class="panel data-panel"><h2>${t.operations}</h2><div id="ops-status"></div></article>
  <article id="timeline" class="panel data-panel"><h2>${t.timeline}</h2>${timeline(t)}</article>
  <article id="knowledge" class="panel data-panel"><h2>${t.knowledge}</h2>${knowledge(t, fa)}</article>
  </div>`, ["/owner.js"]);
}

export const ownerClient = String.raw`
"use strict";
const t = ${JSON.stringify(copy)}[document.documentElement.lang];
const fields = Object.keys(${JSON.stringify(profileFields)});
const profile = document.getElementById("profile-form");
const status = document.getElementById("profile-status");
const scenario = document.getElementById("scenario-output");
const number = new Intl.NumberFormat(document.documentElement.lang, {maximumFractionDigits: 2});
const digits = "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩";

function numeric(value) {
  const normalized = value.trim().replace(/[۰-۹٠-٩]/g, c => String(digits.indexOf(c) % 10)).replace(/[٬,]/g, "").replace(/٫/g, ".");
  return /^\d+(?:\.\d+)?$/.test(normalized) ? Number(normalized) : null;
}

function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

async function json(path, body) {
  const init = body === undefined ? {} : { method: "POST", body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", "X-Ekai-Chat": "1" } };
  const response = await fetch(path, { ...init, redirect: "error" });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error ?? "unavailable");
  return data;
}

function showProfile(data) {
  if (data) for (const field of [...fields, "risk"]) profile.elements.namedItem(field).value = data[field];
}

function showError(error) {
  status.textContent = error.message === "profile_required" ? t.profileRequired :
    /invalid/.test(error.message) ? t.inputError : t.unavailable;
}

function research(rows) {
  const feed = document.getElementById("research-feed");
  feed.replaceChildren();
  if (!rows.length) feed.append(element("p", t.noResearch));
  for (const row of rows) {
    const group = document.createElement("details");
    group.append(element("summary", row.date));
    const body = element("p", row.result?.answer ?? t.researchFailed);
    body.className = "report-body";
    group.append(body);
    for (const source of row.result?.citations ?? []) {
      if (typeof source.url !== "string" || !URL.canParse(source.url) || new URL(source.url).protocol !== "https:") continue;
      const link = element("a", "[" + source.id + "] " + source.name);
      link.href = source.url;
      const attribution = document.createElement("p");
      attribution.append(link, " · " + (source.published_at ?? source.retrieved_at ?? ""),
        source.title ? " · " + source.title : "");
      group.append(attribution);
    }
    feed.append(group);
  }
}

function operations(data) {
  const panel = document.getElementById("ops-status");
  panel.replaceChildren(element("p", t.quota + " " + data.usage.used + "/" + data.usage.limit));
  if(data.observations?.length){
    const fa=document.documentElement.lang==="fa";
    const details=element("details","");
    details.append(element("summary",fa?"اجرای زمان‌بندی‌شدهٔ پیش‌بینی‌ها (UTC)":"Scheduled forecast checks (UTC)"));
    for(const day of data.observations){
      const checks=Object.values(day.checks);
      const success=checks.filter(c=>c.status==="issued" && c.issue_day===day.day).length;
      details.append(element("p",day.day+" · "+(fa?"ثبت‌شده ":"observed ")+number.format(checks.length)+"/12 · "+(fa?"با پیش‌بینی روز ":"with current issue ")+number.format(success)));
    }
    panel.append(details);
  }
  if (data.research) panel.append(element("p", t.researchLatest + " · " + data.research.at +
    (data.research.status === "unavailable" ? " · " + t.researchFailed : "")));
  const alerts = data.alerts;
  if (!alerts) { panel.append(element("p", t.unavailable)); return; }
  panel.append(element("p", t.alertsLatest + " · " + alerts.checked_at));
  if (!Object.keys(alerts.active).length) panel.append(element("p", t.noAlerts));
  const list = document.createElement("ul");
  for (const change of alerts.transitions) {
    list.append(element("li", (t[change.source] ?? change.source) + " · " +
      (change.status === "open" ? t.active : t.resolved) + " · " + change.at));
  }
  panel.append(list);
  if (!alerts.proposals?.length) return;
  panel.append(element("h3", t.proposals));
  for (const proposal of alerts.proposals) {
    const card = document.createElement("section");
    card.append(element("p", (t[proposal.plan] ?? proposal.plan) + " · " + proposal.proposed_at + " · " + t[proposal.status]));
    if (proposal.status === "pending") for (const [status, label] of [["accepted", t.acceptProposal], ["deferred", t.deferProposal]]) {
      const button = element("button", label);
      button.type = "button";
      button.addEventListener("click", async () => {
        button.disabled = true;
        try { await json("/api/operations/proposal", { id: proposal.id, status }); await refreshOperations(); }
        catch { card.append(element("p", t.unavailable)); button.disabled = false; }
      });
      card.append(button);
    }
    panel.append(card);
  }
}

function forecasts(rows) {
  const target = document.getElementById("forecast-rows");
  if (!rows.length) { target.append(element("p", t.noForecast)); return; }
  const table = document.createElement("table");
  const head = table.createTHead().insertRow();
  for (const key of ["asOf", "target", "method", "point", "actual", "error", "interval"]) head.append(element("th", t[key]));
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    const score = row.outcome?.status === "scored" ? row.outcome : null;
    const actual = score ? number.format(score.actual) : row.outcome ? t.missing : t.pending;
    const band = row.interval ? number.format(row.interval.lower) + " – " + number.format(row.interval.upper) : "—";
    for (const value of [row.issued_at, row.target_day, t[row.method] ?? row.method, number.format(row.point), actual,
      score ? number.format(score.absolute_error) : "—", band]) tr.append(element("td", value));
  }
  target.append(table);
  const results = rows.filter(row => row.outcome?.status === "scored");
  const methods = [...new Set(results.map(row => row.method))];
  const metrics = document.getElementById("forecast-metrics");
  if (methods.length > 1) metrics.append(element("p", t.paired));
  for (const method of methods) {
    const scored = results.filter(row => row.method === method && methods.every(candidate =>
      results.some(other => other.method === candidate && other.target_day === row.target_day))).map(row => row.outcome);
    if (!scored.length) continue;
    const mean = key => scored.reduce((sum, result) => sum + result[key], 0) / scored.length;
    const bands = scored.filter(result => typeof result.covered === "boolean");
    const coverage = bands.length ? " · " + t.coverage + " " + bands.filter(result => result.covered).length + "/" + bands.length : "";
    metrics.append(element("p", t[method] + " · " + t.metrics + " " + scored.length + " · " +
      t.mae + " " + number.format(mean("absolute_error")) + " · " + t.mape + " " + number.format(mean("absolute_percentage_error")) + "%" + coverage));
  }
}

profile.addEventListener("submit", async event => {
  event.preventDefault();
  const form = new FormData(profile);
  const payload = Object.fromEntries(fields.map(field => [field, numeric(form.get(field))]));
  payload.risk = form.get("risk");
  try { showProfile(await json("/api/profile", payload)); scenario.replaceChildren(); status.textContent = t.saved; }
  catch (error) { showError(error); }
});

document.getElementById("clear-profile").addEventListener("click", async () => {
  if (!confirm(t.clearConfirm)) return;
  try { await json("/api/profile", { action: "clear" }); profile.reset(); scenario.replaceChildren(); status.textContent = t.cleared; }
  catch (error) { showError(error); }
});

const scenarioForm=document.getElementById("scenario-form");
const cpiSource=document.getElementById("cpi-assumption-source");
scenarioForm.elements.inflation.addEventListener("input",()=>cpiSource.replaceChildren());
document.getElementById("use-cpi-reference").addEventListener("click",async()=>{
  try {
    const state=await json("/official-cpi.json");
    const row=state.latest;
    if(!["reviewed_official_pdf","validated_official_workbook"].includes(row?.verification) ||
      !row.twelve_month_percent || !Number.isFinite(Number(row.twelve_month_percent)) || Number(row.twelve_month_percent)<0 ||
      !row.source_url || !/^https:\/\/(?:www\.)?amar\.org\.ir\//.test(row.source_url)) throw Error("unavailable");
    scenarioForm.elements.inflation.value=row.twelve_month_percent;
    const ref=element("a","SCI · "+row.period+" · "+number.format(Number(row.twelve_month_percent))+"%");
    ref.href=row.source_url;cpiSource.replaceChildren(ref);status.textContent="";
  } catch { status.textContent=t.unavailable; }
});
scenarioForm.addEventListener("submit", async event => {
  event.preventDefault();
  const percent = numeric(new FormData(event.currentTarget).get("inflation"));
  try {
    const result = await json("/api/profile/scenario", { annual_inflation_percent: percent });
    const list = document.createElement("dl");
    for (const [key, value] of Object.entries(result)) {
      if (typeof value !== "number" || !Object.hasOwn(t, key)) continue;
      list.append(element("dt", t[key]), element("dd", number.format(value)));
    }
    scenario.replaceChildren(list, element("p", t[result.guidance]));
    status.textContent = "";
  } catch (error) { showError(error); }
});

const refreshResearch = () => json("/api/research").then(research)
  .catch(() => document.getElementById("research-feed").textContent = t.unavailable);
const refreshOperations = () => json("/api/operations").then(operations)
  .catch(() => document.getElementById("ops-status").textContent = t.unavailable);
const run = document.getElementById("run-research");
run?.addEventListener("click", async () => {
  const status = document.getElementById("research-status");
  run.disabled = true;
  status.textContent = t.running;
  try {
    const result = await json("/api/research/run", { public_search_allowed: true });
    status.textContent = result.method === "llm" ? "" : (t[result.status] ?? t.unavailable);
    await Promise.all([refreshResearch(), refreshOperations()]);
  } catch { status.textContent = t.unavailable; }
  finally { run.disabled = false; }
});

json("/api/profile").then(showProfile).catch(showError);
refreshResearch();
refreshOperations();
json("/api/forecasts").then(forecasts).catch(() => document.getElementById("forecast-rows").textContent = t.unavailable);
${predictionClient}`;
