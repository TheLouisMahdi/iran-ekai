import { download, sha256 } from "./retrieval.mjs";
import { months, normalize, persianPeriod } from "./persian.mjs";
import { foods, packaged } from "./food-catalog.mjs";
import { dayMs, historyUrl } from "./prediction-core.mjs";
import { getPriceHistory } from "./prediction-service.mjs";

const article = "https://factnameh.com/fa/fact-checks/2026-12-09-iran-food-inflation-kalabarg-1405-08";
const priceUrl = "https://infogram.com/fc-2026-08-31-foodprice-2-1405-04-1hxj48mj0env52v";
const rateUrl = "https://infogram.com/fc-2026-08-31-foodprice-1-1405-04-1hnp27ej0y1dn4g";
const specs = {
  chicken: ["گوشت مرغ", "2 کیلوگرم", 2],
  eggs: ["تخم مرغ", "1 کیلوگرم", 1],
  rice: ["برنج (میانگین ایرانی و خارجی)", "2 کیلوگرم", 2],
  oil: ["روغن (میانگین روغن مایع و نباتی جامد)", "810 گرم", 0.81],
  meat: ["گوشت قرمز (میانگین گوشت گوسفند و گوساله)", "1 کیلوگرم", 1],
  pasta: ["ماکارونی (بسته 500 گرمی)", "700 گرم", 1.4],
  sugar: ["قند و شکر", "نیم کیلوگرم", 0.5],
  milk: ["شیر", "3 کیلوگرم", 3],
  yogurt: ["ماست", "2.5 کیلوگرم", 2.5],
  cheese: ["پنیر (بسته 500 گرمی)", "400 گرم", 0.8],
  pulses: ["حبوبات (میانگین عدس، نخود، لپه، لوبیا قرمز و چیتی)", "1.2 کیلوگرم", 1.2],
};
function check(ok, reason) {
  if (!ok) throw Error(reason);
}
function price(value) {
  check(/^[1-9]\d{0,2}(,\d{3}){1,3}$/.test(value), "bad_toman_price");
  return Number(value.replaceAll(",", ""));
}
export function parsePrices(sheet) {
  check(sheet[0][2].ct.s.map(part => part.v).join("").trim() === "قیمت واحد (تومان)" &&
    sheet[0][3].value === "اقلام کالابرگ", "unexpected_price_header");
  const prices = {}, conflicts = {};
  for (const [i, [key, [label, amount, units]]] of Object.entries(specs).entries()) {
    const [cost, quantity, value, name] = sheet[i+1].map(c => normalize(c.value));
    check(name.replace(/^گوشت مرغ ماشینی$/, "گوشت مرغ") === label && quantity === amount &&
      (foods[key].qty ?? units) === units, "unexpected_food_or_unit_" + key);
    const unit = price(value), reported = price(cost);
    const consistent = Math.abs(unit * units - reported) <= 1;
    prices[key] = consistent ? unit : null;
    if (!consistent) conflicts[key] = { unit, reported };
  }
  return { prices, conflicts };
}
function parseRates(sheet, label) {
  check(sheet[0][0].value === "مواد غذایی" && normalize(sheet[0][1].value) === label, "unexpected_rate_header");
  const rates = {};
  for (const [key, item] of Object.entries(packaged)) {
    const rows = sheet.slice(1).filter(([name]) =>
      normalize(name.value).replace("چای خارجی بسته بندی", "چای خارجی بسته ای") === normalize(item.fa));
    if (!rows.length) continue;
    const value = rows[0][1].value;
    check(rows.length === 1 && /^\d{1,4}(\.\d+)?$/.test(value), "bad_annual_rate");
    rates[key] = Number(value);
  }
  return rates;
}
export function parseChart(bytes, parse, now) {
  check(bytes.length < 900000, "chart_size");
  const html = new TextDecoder("utf-8", {fatal:true}).decode(bytes);
  const match = html.match(/<script>window\.infographicData=(\{[\s\S]*?\});\s*<\/script>/);
  check(match, "chart_json_missing");
  const entities = JSON.parse(match[1]).elements.content.content.entities;
  const charts = Object.values(entities).map(e => e.props?.chartData).filter(c => c?.sheetnames);
  check(charts.length === 1, "ambiguous_chart");
  const { sheetnames, data } = charts[0];
  check(sheetnames.length === data.length && data.length > 0 && data.length <= 36, "bad_sheet_count");
  const rows = new Map();
  for (const [i, raw] of sheetnames.entries()) {
    const label = normalize(raw);
    const [month, year] = label.split(" ");
    const period = year + "-" + String(months.indexOf(month)+1).padStart(2,"0");
    check(label === month+" "+year && months.includes(month) && /^14\d\d$/.test(year) &&
      period < persianPeriod(now) && !rows.has(period), "invalid_food_period");
    rows.set(period, parse(data[i], label));
  }
  return rows;
}

// Group UTC daily averages by the Solar Hijri date of each UTC noon.
// Reject partial months, including a missing first or last observation.
export function monthlyUsd(prices, periods) {
  const totals = new Map();
  for (const period of periods) {
    const [year, month] = period.split("-").map(Number);
    const start = Date.UTC(year + 621, month + 1, 1, 12);
    const days = [];
    for (let i=0; i<64; i++) {
      const noon = start + i * dayMs;
      if (persianPeriod(noon) === period) days.push(prices.get(Math.floor(noon/dayMs)));
    }
    check(days.length >= 29 && days.length <= 31, "invalid_month_window");
    if (days.every(n => Number.isFinite(n) && n>0)) {
      totals.set(period, { mean:days.reduce((a,b) => a+b,0)/days.length, days:days.length });
    }
  }
  return totals;
}

async function capture(url) {
  const bytes = await download(url, 900000, 15000, /^text\/html\b/i);
  const retrieved_at = new Date().toISOString();
  return { bytes, source:{url, retrieved_at, payload_sha256:await sha256(bytes)} };
}
export async function collectFood(previous) {
  const levels = await capture(priceUrl);
  const now = Date.now();
  const table = parseChart(levels.bytes, parsePrices, now);
  const periods = [...table.keys()].sort();
  // Publication times differ. Keep amounts usable while either comparison is pending.
  let annual, annualSource, usd, fx;
  try {
    const rates = await capture(rateUrl);
    annual = parseChart(rates.bytes, parseRates, now);
    annualSource = rates.source;
  } catch (error) {
    if (!previous) throw error;
    annual = new Map();
    annualSource = previous.annual;
  }
  try {
    const {series, digest, received} = await getPriceHistory("usd");
    usd = monthlyUsd(series.prices, periods);
    fx = {url:historyUrl("usd"), generated:series.generated, retrieved_at:new Date(received).toISOString(), payload_sha256:digest};
  } catch (error) {
    if (!previous) throw error;
    usd = new Map();
    fx = previous.fx;
  }
  const observations = periods.map(period => ({
    period, ...table.get(period), yoy:annual.get(period) ?? {}, usd:usd.get(period) ?? null,
  }));
  const snapshot = {
    version:1, calendar:"solar-hijri", scope:"Iran urban, SCI via Factnameh", denomination:"toman",
    article, levels:levels.source, annual:annualSource, fx,
    observations,
  };
  return snapshot;
}
