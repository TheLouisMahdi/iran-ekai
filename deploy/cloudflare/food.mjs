import seed from "./food-release.mjs";
import { foods, packaged } from "./food-catalog.mjs";
import { months } from "./persian.mjs";

export const observations = seed.observations;
export const announcements = seed.announcements;
export const latestPeriod = observations.at(-1).period;
export const core = Object.keys(foods).filter(id => foods[id].qty);
export const foodSources = (seed) => [
  { name:"فکت‌نامه · بازنشر و محاسبه از داده‌های مرکز آمار / SCI via Factnameh", url:seed.article },
  { name:"فکت‌نامه · قیمت واحد / Unit prices", ...seed.levels },
  { name:"فکت‌نامه · تغییر نقطه‌به‌نقطه / Year-on-year changes", ...seed.annual },
  { name:"نرخ‌آرا · NerkhAra USD", ...seed.fx },
];
export const citations = foodSources(seed);
export function previousMonth(period) {
  const [year, month] = period.split("-").map(Number);
  return month === 1 ? (year-1)+"-12" : year+"-"+String(month-1).padStart(2,"0");
}
const yearFormat = new Intl.NumberFormat("fa",{useGrouping:false});
const formats = new Map();
function formatter(lang, digits, style) {
  const key = [lang,digits,style].join("-");
  if (!formats.has(key)) formats.set(key,new Intl.NumberFormat(lang,{
    style, maximumFractionDigits:digits, signDisplay:style === "percent" ? "exceptZero" : "auto",
  }));
  return formats.get(key);
}
export function monthName(period, lang) {
  return lang === "fa" ? months[Number(period.slice(-2))-1]+" "+yearFormat.format(Number(period.slice(0,4)))
    : period + " SH";
}
export function unit(id, lang) {
  const pack = foods[id].pack;
  return lang === "fa" ? (pack ? "۵۰۰ گرم" : "۱ کیلوگرم") : (pack ? "500 g" : "1 kg");
}
export function number(n, lang, digits=0) {
  return Number.isFinite(n) ? formatter(lang,digits,"decimal").format(n) : "—";
}
export function percent(n, lang) {
  if (!Number.isFinite(n)) return "—";
  return formatter(lang,2,"percent").format(n/100);
}
const valid = price => Number.isFinite(price) && price > 0;
export const change = (a,b) => valid(a) && valid(b) ? (b/a-1)*100 : null;
export function basket(prices) {
  if (!core.every(id => valid(prices?.[id]))) return null;
  // Quantities are in tenths of the quoted unit. Round only for display.
  return core.reduce((sum,id) => sum + prices[id] * Math.round(foods[id].qty*10), 0)/10;
}
export function compare(to=latestPeriod, from=previousMonth(to), data=observations) {
  const a = data.find(row => row.period === from), b = data.find(row => row.period === to);
  if (!b || from >= to) return null;
  const before = basket(a?.prices), cost = basket(b.prices);
  const growth = change(before,cost), usd = change(a?.usd?.mean,b.usd?.mean);
  const prices = Object.fromEntries(Object.keys(foods).map(id => {
    const was = a?.prices[id] ?? null, now = b.prices[id] ?? null;
    return [id,{was,now,change:change(was,now)}];
  }));
  const contributions = growth == null ? [] : core.map(id => ({
    id, toman:(prices[id].now-prices[id].was)*foods[id].qty,
  })).sort((x,y) => y.toman-x.toman);
  return { from, to, before, cost, growth, purchasingPower:change(cost,before), usd,
    gap:growth == null || usd == null ? null : growth-usd,
    prices, contributions, yoy:b.yoy };
}
export function foodEvidence(period,release=seed) {
  const observations=release.observations;
  const result = compare(period,undefined,observations);
  if (!result) return {data:{status:"unavailable", available:observations.map(r=>r.period)},evidence:[]};
  return {data:{
    scope:"Urban Iran. SCI via Factnameh. Monthly archive, latest revision. Experimental fixed quantities, not CPI, live retail, or causal evidence.",
    calendar:"Solar Hijri", from:result.from, to:result.to,
    basket_toman:result.cost, previous_toman:result.before, basket_change_pct:result.growth,
    fixed_budget_quantity_change_pct:result.purchasingPower, usd_mean_change_pct:result.usd, gap_pp:result.gap,
    items:Object.entries(result.prices).map(([id,p])=>({
      name:foods[id].en, unit:unit(id,"en"), basket_units:foods[id].qty ?? 0, toman:p.now, change_pct:p.change,
    })),
    packaged_yoy_pct:Object.fromEntries(Object.entries(result.yoy).map(([id,value])=>[packaged[id].en,value])),
  }, evidence:foodSources(release)};
}
