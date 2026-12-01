import { dayKey, dayLabel, dayMs, historyUrl } from "./prediction-core.mjs";
import { months, normalize } from "./persian.mjs";
import { tehranDay } from "./market-quotes.mjs";
import { getPriceHistory } from "./prediction-service.mjs";
import { download } from "./retrieval.mjs";

const indexSources = [
  { url:"https://tindex.app/indicators/stock-energy/TEDPIX/", name:"Tindex · TEDPIX", table:"htable" },
  { url:"https://www.tgju.org/profile/bourse/history", name:"TGJU · Tehran Stock Exchange index", table:"history-table" },
];
export const equityWindows = [7, 30, 60];

const persianClock = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
  timeZone:"UTC", year:"numeric", month:"numeric", day:"numeric",
});
function persianDateMap(asOf) {
  const entries = [];
  for (let day = asOf - 120; day < asOf; day++) {
    const {year,month,day:date} = Object.fromEntries(persianClock.formatToParts(day*dayMs)
      .filter(part=>part.type!=="literal").map(part=>[part.type,Number(part.value)]));
    entries.push([date + " " + months[month-1] + " " + year,day]);
  }
  return new Map(entries);
}
const cells = row => [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(match =>
  normalize(match[1].replace(/<!--[\s\S]*?-->/g,"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ")));
const price = value => /^(?:\d{1,3}(?:[,٬]\d{3})+|\d+)(?:\.\d+)?$/u.test(value)
  ? Number(value.replace(/[,٬]/g,"")) : NaN;

export function parseEquityArchive(html, tableClass, asOf) {
  if (!indexSources.some(source=>source.table===tableClass)) throw Error("unknown_index_archive");
  const region = new RegExp('<table\\b[^>]*class="[^"]*\\b' + tableClass + '\\b[^"]*"[^>]*>([\\s\\S]*?)<\\/table>',"i");
  const table = html.match(region)?.[1];
  if (!table || !/پایانی/.test(table)) throw Error("index_history_layout");
  const days = persianDateMap(asOf);
  const rows = new Map();
  const body = table.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] ?? "";
  for (const line of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const columns = cells(line[1]);
    const day = tableClass === "htable" ? days.get(columns[0]) :
      columns.length === 8 && /^\d{4}\/\d{2}\/\d{2}$/u.test(columns[6])
        ? dayKey(columns[6].replaceAll("/","-")) : null;
    if (!Number.isInteger(day) || day < asOf-120 || day >= asOf) continue;
    const [open,second,third,close] = columns.slice(tableClass === "htable" ? 1 : 0).map(price);
    const [high,low] = tableClass === "htable" ? [second,third] : [third,second];
    if (![open,high,low,close].every(n=>Number.isFinite(n)&&n>0) || high<low || close<low-1 || close>high+1 ||
        (open===close && open===high && open===low)) continue;
    if (rows.has(day) && rows.get(day) !== close) throw Error("conflicting_index_history");
    rows.set(day,close);
  }
  if (rows.size < 3) throw Error("no_verified_index_sessions");
  return [...rows].sort(([a],[b])=>a-b);
}

async function indexHistory(asOf) {
  for (const source of indexSources) {
    try {
      const cache = globalThis.caches?.default;
      const key = new Request("https://iran-ekai-public-assistant.poimu80.workers.dev/_feed/tedpix/" + source.table + "/" + asOf);
      const cached = cache && await cache.match(key);
      if (cached) return { rows:await cached.json(), source };
      const entry = await download(source.url,1_000_000,6500,/^text\/html\b/i);
      const rows = parseEquityArchive(new TextDecoder("utf-8",{fatal:true}).decode(entry),source.table,asOf);
      if (cache) await cache.put(key,Response.json(rows,{ headers:{"Cache-Control":"public, max-age=1800"} })).catch(()=>null);
      return { rows, source };
    } catch {
      // If the first publisher is unavailable, try the secondary archive.
    }
  }
  return null;
}

export function compareEquityAndFx(equity, fx, days, asOf) {
  if (!equity?.rows?.length) return { status:"index_unavailable" };
  const [last, close] = equity.rows.at(-1);
  const base = { status:"index_only", latest:{ date:dayLabel(last), points:close },
    days_since_last_session:asOf-last, requested_window_days:days };
  const common = equity.rows.filter(([day])=>Number.isFinite(fx?.prices?.get(day)) && fx.prices.get(day)>0);
  const end = common.at(-1);
  if (!end || last-end[0]>4) return base;
  const goal = end[0]-days;
  const start = common.find(([day])=>day>=goal);
  if (!start || start[0]-goal>4 || start[0]>=end[0]) return base;
  const equityFactor = end[1]/start[1];
  const fxFactor = fx.prices.get(end[0])/fx.prices.get(start[0]);
  const percent = n => Number(((n-1)*100).toFixed(2));
  return { ...base, status:"compared", first_date:dayLabel(start[0]), last_date:dayLabel(end[0]),
    index_change_percent:percent(equityFactor), usd_toman_change_percent:percent(fxFactor),
    index_relative_to_usd_percent:percent(equityFactor/fxFactor) };
}

export async function equityContext({ days }, now = new Date(), sources = {}) {
  if (!equityWindows.includes(days)) throw Error("unsupported_equity_window");
  const asOf = dayKey(tehranDay(now));
  const [equity, fx] = await Promise.all([
    Promise.resolve().then(() => (sources.indexHistory ?? indexHistory)(asOf)).catch(()=>null),
    Promise.resolve().then(() => (sources.priceHistory ?? getPriceHistory)("usd")).then(result=>result.series).catch(()=>null),
  ]);
  const data = compareEquityAndFx(equity,fx,days,asOf);
  const evidence = [];
  if (equity) evidence.push({ name:equity.source.name, url:equity.source.url, kind:"index_republication", published_at:data.latest.date });
  if (data.status==="compared") evidence.push({ name:"NerkhAra · USD daily averages", url:historyUrl("usd"), kind:"indicative", published_at:fx.generated });
  return { data, evidence };
}

const stockTerms = /(?:^|\s)(?:بورس|شاخص کل|بازار سهام|بازار سرمایه)|\b(?:tedpix|tehran stock exchange)\b/u;
const namedSecurity = /نماد|کدال|فرابورس|بورس کالا|شاخص هم وزن|ارزش معاملات|سهام \p{L}+ی\b|\b(?:ticker|ifx|equal.weight)\b/u;
export async function equityAnswer(question, lang, now = new Date(), sources = {}) {
  const text = normalize(question.toLowerCase());
  if (!stockTerms.test(text) || namedSecurity.test(text) || /مالیات|معافیت|\b(?:tax|vat)\b/u.test(text)) return null;
  if (!/شاخص|بازده|اثر|تاثیر|تأثیر|مقایسه|دلار|مسکن|قیمت|چند|index|return|impact|affect|compare|usd|housing/u.test(text)) return null;
  const fa = lang === "fa";
  const t = (persian,english) => fa ? persian : english;
  const window = /دو ماه|60\s*روز|60\s*days|two months/u.test(text) ? 60 :
    /ماه|30\s*days|month/u.test(text) ? 30 : 7;
  const { data, evidence } = await equityContext({days:window},now,sources);
  if (!data.latest) return { method:"deterministic_evidence", status:"unavailable", context:null, citations:[],
    answer:t("دادهٔ معتبر پایانی شاخص کل بورس تهران فعلاً در دسترس نیست.","A valid TEDPIX close is currently unavailable.") };
  const fmt = new Intl.NumberFormat(lang,{maximumFractionDigits:2});
  const percent = n => fmt.format(n) + t("٪","%");
  const title = t("شاخص کل بورس تهران", "Tehran Stock Exchange total index");
  const lines = ["**" + title + "** · " + fmt.format(data.latest.points) + t(" واحد", " points") +
    " · " + data.latest.date + t(" (آخرین پایانی موجود در منبع)", " (latest available close in the source)")];
  if (data.days_since_last_session>6) lines.push(t("آخرین دادهٔ منبع قدیمی است.", "The source's latest observation is stale."));
  if (data.status==="compared") {
    lines.push(t("در بازهٔ مشترک ", "Over the matched dates ") + data.first_date + " — " + data.last_date,
      "- " + t("تغییر شاخص کل", "Index change") + " · **" + percent(data.index_change_percent) + "**",
      "- " + t("تغییر نرخ دلار به تومان", "USD/toman change") + " · **" + percent(data.usd_toman_change_percent) + "**",
      "- " + t("تغییر شاخص پس از تعدیل با دلار", "USD-adjusted index change") + " · **" + percent(data.index_relative_to_usd_percent) + "**");
  } else lines.push(t("برای این بازه دادهٔ هم‌تاریخ کافی برای مقایسه با دلار پیدا نشد.",
    "There are insufficient matched observations for the requested comparison."));
  if (/اثر|تاثیر|تأثیر|دلار|مسکن|impact|affect|usd|housing/u.test(text)) {
    lines.push(t("دلار گران‌تر می‌تواند درآمد تومانی صادرکننده را بالا ببرد و هزینهٔ واردکننده را افزایش دهد. نرخ ارز قابل‌دسترسی شرکت، هزینه‌ها و نرخ تنزیل تعیین می‌کنند اثر خالص چه باشد. این مقایسه هم‌حرکتی بازارها را نشان می‌دهد.",
      "A stronger dollar can lift exporters’ toman revenues and raise importers’ costs. The company's effective currency rate, costs and discount rate shape the net effect. These figures compare observed market moves."));
  }
  if (/مسکن|ملک|housing|property/u.test(text)) lines.push(t(
    "برای مقایسه با مسکن، قیمت معاملاتی هر متر در یک شهر و محله و دو دورهٔ هم‌تعریف لازم است. قیمت آگهی را جداگانه گزارش می‌کنم.",
    "A housing comparison needs transaction prices per square metre for comparable periods and geography. Asking prices are a separate series."));
  return { method:"deterministic_evidence", status:data.status==="compared"?"answered":"partial", context:null,
    answer:lines.join("\n\n"), citations:evidence };
}
