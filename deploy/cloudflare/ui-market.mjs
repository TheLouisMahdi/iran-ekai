import snapshot from "./snapshot.json" with { type: "json" };
import brent from "./brent-monthly.json" with { type: "json" };
import { instruments } from "./market-quotes.mjs";
import { escape, icon, sectionHeading, tableRegion } from "./ui-shell.mjs";
import { historyChart } from "./ui-chart.mjs";
import { foodPanel } from "./ui-food.mjs";
import { sectorPanels } from "./ui-sectors.mjs";
import { categories } from "./sector-catalog.mjs";

const keys = { usd: "usd", eur: "eur", usdt: "usdt", "gold-18k": "gold" };
const unit = (fa, id) => id === "xau" ? (fa ? "دلار" : "USD") : (fa ? "تومان" : "Toman");
const number = lang => new Intl.NumberFormat(lang, { maximumFractionDigits: 4 });

export function marketPanel(lang, { quotes, providers }, { compact = false, quoteUrl = "/markets.json" } = {}) {
  const fa = lang === "fa";
  const format = number(lang);
  const clock = new Intl.DateTimeFormat(lang, { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "medium" });
  const labels = fa ? ["نماد", "قیمت", "واحد", "زمان منبع (تهران)", "تازگی"] : ["Instrument", "Price", "Unit", "Source time (Tehran)", "Freshness"];
  const price = id => `<bdi data-value>${quotes[id] ? format.format(quotes[id].value) : "—"}</bdi>`;
  const time = id => {
    const datetime = quotes[id]?.publisher_updated_at;
    return `<time dir="auto" data-time${datetime ? ` datetime="${escape(datetime)}"` : ""}>${datetime ? clock.format(new Date(datetime)) : "—"}</time>`;
  };
  const freshness = id => `<span class="freshness" data-status>${quotes[id] ? (quotes[id].stale ? (fa ? "قدیمی" : "Stale") : (fa ? "تازه" : "Fresh")) : "—"}</span>`;
  const title = fa ? "تابلوی قیمت‌ها" : "Price board";
  const refresh = fa ? "به‌روزرسانی ارز و طلا" : "Refresh currencies and gold";
  const provider = name => providers[name]?.status === "available" ? (fa ? "دریافت شد" : "Received")
    : providers[name] ? (fa ? "آخرین دریافت ناموفق" : "Latest check failed") : (fa ? "در انتظار دریافت" : "Awaiting first check");
  const cards = Object.keys(keys).map(id => `<div class="quote-card" data-market-id="${id}">
    <div class="quote-label"><span class="tile">${icon(keys[id])}</span><strong>${instruments[id][fa ? 1 : 0]}</strong></div>
    <div class="quote-price">${price(id)} <span>${unit(fa, id)}</span></div>
    <div class="quote-foot">${icon("clock")}${time(id)}${freshness(id)}</div>
  </div>`).join("");
  const rows = Object.entries(instruments).map(([id, [en, persian, group]]) =>
    `<tr data-market-id="${id}" data-market-group="${group}"><th scope="row">${fa ? persian : en}</th>
    <td class="table-price">${price(id)}</td><td>${unit(fa, id)}</td><td>${time(id)}</td><td>${freshness(id)}</td></tr>`).join("");
  const filters = [
    ["all", fa ? "همه" : "All"], ["currency", fa ? "ارز" : "Currencies"], ["gold", fa ? "طلا و سکه" : "Gold & coins"],
    ["food", fa ? "خوراکی‌ها" : "Groceries"],
    ...Object.entries(categories).map(([id,category])=>[id,category[lang]]),
  ];
  return `<section id="market-quotes" class="quote-workspace${compact ? " compact-markets" : ""}" aria-labelledby="market-title">
    <div class="quote-grid">${cards}</div>
    <article class="panel market-panel">
      ${sectionHeading("market-title", title, "markets", `<button class="icon-button refresh-quotes" type="button" aria-label="${refresh}" title="${refresh}">${icon("refresh")}</button>`)}
      <div class="market-tools" role="group" aria-label="${fa ? "گروه قیمت‌ها" : "Filter prices"}">
        ${filters.map(([id, name]) => `<button type="button" aria-pressed="${id === "all"}" data-filter="${id}">${name}</button>`).join("")}</div>
      <div data-live-prices>
      ${tableRegion(title, `<table class="quote-table"><thead><tr>${labels.map(label => `<th scope="col">${label}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>`)}
      <p class="refresh-status" role="status" data-refresh-status></p>
      <details class="market-meta"><summary>${fa ? "منابع و زمان دریافت" : "Sources and timestamps"}</summary>
        <p>${fa ? "قیمت‌های داخلی برآورد بازار آزادند." : "Domestic prices are indicative free-market estimates."}</p>
        <ul><li><a href="https://nerkhara.com" dir="ltr">NerkhAra</a> · <span data-provider-status="nerkhara">${provider("nerkhara")}</span></li>
        <li><a href="https://gold-api.com" dir="ltr">Gold API</a> · <span data-provider-status="gold-api.com">${provider("gold-api.com")}</span></li></ul>
        <a href="${escape(quoteUrl)}">${fa ? "داده‌های قیمت" : "Quote data"}</a>
      </details></div>
      <p class="market-meta" data-economic-status role="status"></p>
      <div data-economic-panels>${foodPanel(lang)}${sectorPanels(lang)}</div>
    </article></section>`;
}

export function referenceHistory(lang, dataUrl = "/snapshot.json") {
  const fa = lang === "fa";
  const title = fa ? "تورم سالانه قیمت مصرف‌کننده در ایران" : "Iran’s annual consumer price inflation";
  const percent = fa ? "درصد" : "%";
  const formatter = new Intl.NumberFormat(lang, { maximumFractionDigits: 2, useGrouping: false });
  const points = snapshot.observations.filter(({ value }) => value != null && value !== "").map(({ year, value }) => ({
    x: year, value: Number(value), label: formatter.format(year),
  }));
  const rows = snapshot.observations.map(({ year, value }) =>
    `<tr><th scope="row"><bdi>${formatter.format(year)}</bdi></th>
      <td><bdi${value == null ? "" : ` data-exact-value="${escape(value)}"`}>${value == null ? "—" : formatter.format(Number(value))}</bdi></td></tr>`).join("");
  return `<article class="panel data-panel" aria-labelledby="snapshot-title">
    ${sectionHeading("snapshot-title", title, "markets")}
    ${historyChart(points, lang, title, percent)}
    <details><summary>${fa ? "داده‌ها و منبع" : "Data and source"}</summary>
      ${tableRegion(title, `<table><thead><tr><th scope="col">${fa ? "سال میلادی" : "Year"}</th><th scope="col">${fa ? "تورم سالانه (درصد)" : "Annual inflation (%)"}</th></tr></thead><tbody>${rows}</tbody></table>`)}
      <p class="source-meta">${fa ? "نسخهٔ داده" : "Dataset revision"} <bdi>${escape(snapshot.revision)}</bdi></p>
      <footer class="source-links"><a href="${escape(snapshot.citation_url)}">${fa ? "بانک جهانی" : "World Bank"}</a>
        <a href="${escape(snapshot.license_url)}">${escape(snapshot.license)}</a>
        <a href="${escape(dataUrl)}">${fa ? "دریافت داده JSON" : "Download JSON"}</a></footer>
    </details></article>`;
}

export function archivedMarkets(lang, history) {
  if (!Array.isArray(history)) return "";
  const fa = lang === "fa";
  const format = number(lang);
  const dates = new Intl.DateTimeFormat(lang, { timeZone: "Asia/Tehran", dateStyle: "medium" });
  const sections = Object.keys(instruments).map(id => {
    const series = history.filter(sample => Number.isFinite(sample.quotes?.[id]?.value) && /^\d{4}-\d{2}-\d{2}$/.test(sample.day))
      .map(sample => ({ x: Date.parse(sample.day), value: sample.quotes[id].value, label: dates.format(new Date(sample.day)) }));
    const label = instruments[id][fa ? 1 : 0];
    const chart = historyChart(series, lang, label, unit(fa, id));
    if (!chart) return "";
    const rows = series.map(point => `<tr><th scope="row"><bdi>${escape(point.label)}</bdi></th><td><bdi>${format.format(point.value)}</bdi></td></tr>`).join("");
    return `<details><summary>${label}</summary>${chart}<details class="chart-data"><summary>${fa ? "جدول داده‌ها" : "Data table"}</summary>
      ${tableRegion(label, `<table><thead><tr><th scope="col">${fa ? "تاریخ" : "Date"}</th><th scope="col">${unit(fa, id)}</th></tr></thead><tbody>${rows}</tbody></table>`)}</details></details>`;
  }).join("");
  if (!sections) return "";
  return `<article class="panel data-panel" aria-labelledby="history-title">
    ${sectionHeading("history-title", fa ? "نمونه‌های روزانه قیمت" : "Daily price samples", "markets")}
    ${sections}<footer class="source-links"><a href="/market-history.json">${fa ? "دریافت داده JSON" : "Download JSON"}</a></footer></article>`;
}

export function oilHistory(lang) {
  const fa = lang === "fa";
  const title = fa ? "نفت برنت · میانگین ماهانه" : "Brent crude · monthly average";
  const unit = fa ? "دلار برای هر بشکه" : "USD per barrel";
  const dates = new Intl.DateTimeFormat(lang, { calendar: "gregory", timeZone: "UTC", month: "short", year: "numeric" });
  const format = number(lang);
  const points = brent.periods.slice(-24).map(({ month, average }) => ({
    x: Date.parse(month + "-01"),
    value: Number(average),
    label: dates.format(new Date(month + "-01")),
  }));
  const rows = points.map(point => `<tr><th scope="row"><bdi>${escape(point.label)}</bdi></th><td><bdi>${format.format(point.value)}</bdi></td></tr>`).join("");
  return `<article class="panel data-panel" aria-labelledby="oil-title">
    ${sectionHeading("oil-title", title, "markets")}${historyChart(points, lang, title, unit)}
    <details><summary>${fa ? "داده‌ها و منبع" : "Data and source"}</summary>
      ${tableRegion(title, `<table><thead><tr><th scope="col">${fa ? "ماه میلادی" : "Month"}</th><th scope="col">${unit}</th></tr></thead><tbody>${rows}</tbody></table>`)}
      <footer class="source-links"><a href="${escape(brent.source_url)}" dir="ltr">EIA / FRED</a>
        <a href="${escape(brent.terms)}">${fa ? "شرایط استفاده" : "Terms of use"}</a></footer>
    </details></article>`;
}
