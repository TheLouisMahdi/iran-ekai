import { financeReferenceAnswer } from "./finance-knowledge.mjs";
import events from "../../data/phase02/iran-events.json" with { type: "json" };
import { instruments, tehranDay } from "./market-quotes.mjs";
import { normalize } from "./persian.mjs";

export const marketSources = {
  nerkhara: { name: "NerkhAra", url: "https://nerkhara.com/en/api/" },
  "gold-api.com": { name: "Gold API", url: "https://gold-api.com/faqs" },
};

const topics = {
  "gold-mesghal": /آب شده|مثقال|melted gold|mesghal/u,
  "gold-24k": /24\s*(?:عیار|k)/u,
  "gold-18k": /18\s*(?:عیار|k)|(?<![\p{L}])طلا(?:ی)?(?![\p{L}])|\bgold\b/u,
  "coin-emami": /امامی|emami/u,
  "coin-bahar-azadi": /بهار آزادی|bahar azadi/u,
  "coin-half": /نیم\s*سکه|half coin/u,
  "coin-quarter": /ربع\s*سکه|quarter coin/u,
  xau: /اونس|طلای جهانی|\bxau\b|world gold|global gold/u,
  usdt: /تتر|\busdt\b|tether/u,
  usd: /دلار|\busd\b|dollar/u,
  aed: /درهم|\baed\b|dirham/u,
  eur: /یورو|\beur\b|euro/u,
  gbp: /پوند|\bgbp\b|pound/u,
  try: /لیر|turkish lira|\btry\/irt\b/u,
  cny: /یوان|\bcny\b|yuan/u,
};
const followup = /^(?:و\s*)?(?:تازه[‌ ]است|منبع(?:ش)?|کی|به روزه|به ریال|تغییرش|دیروز|هفته پیش|what about it|source|how fresh|in rials|yesterday|last week)[؟?\s]*$/u;

export function assetReferences(q) {
  const matches = Object.keys(topics).map(id => [id, q.search(topics[id])])
    .filter(([, position]) => position >= 0).sort((a, b) => a[1] - b[1]).map(([id]) => id);
  return matches.includes("xau") || matches.includes("gold-24k") || matches.includes("gold-mesghal")
    ? matches.filter(id => id !== "gold-18k" || /18\s*(?:عیار|k)/u.test(q)) : matches;
}

export function parseQuestion(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const { question, lang = "fa", context = null } = payload;
  if (typeof question !== "string" || !question.trim() || question.length > 420 ||
      !["fa", "en"].includes(lang) ||
      (context !== null && (typeof context !== "string" || !Object.hasOwn(instruments, context)))) return null;
  return { question: question.trim(), lang, context };
}

function route({ question, context }) {
  const q = normalize(question.toLowerCase()).replace(/\u200d/g, "");
  const past = /دیروز|پریروز|هفته\s*(?:ی )?پیش|گذشته|پارسال|ماه پیش|\b(?:13|14|19|20)\d{2}\b|yesterday|last (?:week|month|year)|history|historical/u.test(q);
  const asksFuture = /فردا|هفته بعد|ماه بعد|پیش بینی|بخر|بفروش|tomorrow|next week|forecast|should i buy|should i sell/u.test(q);
  if (asksFuture) return { type: "forecast" };
  if (/تعلیق|بازگشایی|توقف\s*(?:معامله|معاملات|خرید)|suspension|resum(?:e|ption)|trading halt/u.test(q)) return { type: "suspension" };
  if (/رویداد|تحریم|مذاکرات|بودجه|\bevents?\b|sanctions|negotiat|budget/u.test(q)) {
    return { type: "events", category: /تحریم|sanction/u.test(q) ? "sanction"
      : /مذاکرات|negotiat/u.test(q) ? "negotiation" : /بودجه|budget/u.test(q) ? "budget" : null };
  }
  if (/قدرت خرید|purchasing power|real value/u.test(q)) return { type: "purchasing", q };
  if (/تورم|شاخص قیمت|\bcpi\b|inflation/u.test(q)) {
    if (past || /(?:\b(?:13|14|19|20)\d{2}\b)|تاریخی|مقایسه/u.test(q)) return { type: "cpi_history" };
    return { type: "cpi" };
  }
  const conversion = q.match(/(?:^|\s)(\d+(?:[٬,]\d{3})*(?:\.\d+)?)\s*(ریال|تومان|rials?|tomans?)\s+(?:چند\s*|به\s*|to\s*)(ریال|تومان|rials?|tomans?)/u);
  if (conversion) return { type: "convert", conversion };
  const ids = assetReferences(q);
  if (/آرشیو|تاریخچه|گزارش روزانه|daily report|archive/u.test(q) && ids.length === 0) return { type: "report" };
  if (!ids.length && context && followup.test(q)) ids.push(context);
  if (!ids.length) return { type: "unsupported" };
  if (past || /آرشیو|تاریخچه|چند بود|was the .*price/u.test(q)) return { type: "history", ids, q };
  return { type: "quotes", ids, ratio: /نسبت|cross.rate|ratio/u.test(q), rials: /به ریال|in rials/u.test(q) };
}

const t = (lang, fa, en) => lang === "fa" ? fa : en;
const num = (value, lang) => new Intl.NumberFormat(lang, { maximumFractionDigits: 4 }).format(value);
const stamp = (date, lang) => new Intl.DateTimeFormat(lang, {
  timeZone: "Asia/Tehran", dateStyle: "medium", timeStyle: "short",
}).format(new Date(date));
const number = value => Number(value.replace(/[٬,]/g, ""));
const toman = unit => unit === "تومان" || unit.startsWith("toman");
const quoteName = (id, lang) => instruments[id][lang === "fa" ? 1 : 0];
const unitName = (unit, lang) => ({
  IRT: t(lang, "تومان", "toman"), IRR: t(lang, "ریال", "rial"), USD: t(lang, "دلار آمریکا", "USD"),
})[unit];

function evidence(source, publishedAt, status) {
  return { ...source, published_at: publishedAt ?? null, status };
}

function makeResponse(status, answer, citations = [], context = null) {
  return { status, answer, citations, context, method: "deterministic_evidence" };
}

function quoteLine(lang, id, quote, rials = false) {
  const value = rials && quote.unit === "IRT" ? quote.value * 10 : quote.value;
  const unit = rials && quote.unit === "IRT" ? "IRR" : quote.unit;
  const clock = stamp(quote.publisher_updated_at, lang);
  const kind = quote.kind === "spot_reference" ? t(lang, "مرجع قیمت لحظه‌ای", "spot reference")
    : t(lang, "برآورد غیرقابل اتکا برای اجرای معامله", "indicative estimate, not an executable quote");
  return `${quoteName(id, lang)}: ${num(value, lang)} ${unitName(unit, lang)} · ${clock} · ${kind}${quote.stale ? t(lang, " · داده کهنه", " · stale") : ""}`;
}

async function marketAnswer(intent, lang, market) {
  const { quotes } = await market();
  const lines = [];
  const citations = [];
  let fresh = 0;
  for (const id of intent.ids) {
    const quote = quotes[id];
    if (!quote) {
      lines.push(t(lang, `${quoteName(id, lang)}: مشاهده در دسترس نیست.`, `${quoteName(id, lang)}: observation unavailable.`));
      continue;
    }
    lines.push(quoteLine(lang, id, quote, intent.rials));
    citations.push(evidence(marketSources[quote.source], quote.publisher_updated_at, quote.stale ? "stale" : quote.kind));
    if (!quote.stale) fresh++;
  }
  if (intent.ratio) {
    const [a, b] = intent.ids.map(id => quotes[id]);
    const timeDifference = a && b ? Math.abs(Date.parse(a.publisher_updated_at) - Date.parse(b.publisher_updated_at)) : Infinity;
    if (intent.ids.length === 2 && a && b && !a.stale && !b.stale && a.unit === "IRT" && b.unit === "IRT" && timeDifference <= 120_000) {
      lines.push(t(lang, `نسبت برآوردها به ترتیب نمایش: ${num(a.value / b.value, lang)}`,
        `Ratio of the indicative quotes in display order: ${num(a.value / b.value, lang)}`));
    } else {
      lines.push(t(lang, "برای محاسبه نسبت، دو نرخ تومانی تازه با فاصله زمانی حداکثر دو دقیقه لازم است.",
        "A ratio needs two fresh toman quotes published within two minutes of one another."));
    }
  }
  lines.push(t(lang, "وضعیت معامله از این داده مشخص نیست.", "Trading status is unknown in this feed."));
  return makeResponse(fresh === intent.ids.length ? "answered" : fresh ? "partial" : "unavailable",
    lines.join("\n"), citations, intent.ids.length === 1 ? intent.ids[0] : null);
}

function cpiText(lang, row, heading) {
  return t(lang,
    `${heading} · ماه شمسی ${row.period} · سال پایه ${row.base_year}\nشاخص ${num(row.index, lang)}، ماهانه ${num(row.monthly_percent, lang)}٪، نقطه‌به‌نقطه ${num(row.year_on_year_percent, lang)}٪، دوازده‌ماهه ${num(row.twelve_month_percent, lang)}٪`,
    `${heading} · Solar Hijri period ${row.period} · base year ${row.base_year}\nIndex ${num(row.index, lang)}; monthly ${num(row.monthly_percent, lang)}%; year-on-year ${num(row.year_on_year_percent, lang)}%; trailing twelve months ${num(row.twelve_month_percent, lang)}%.`);
}

async function inflationAnswer(lang, official) {
  const { latest, last_attempt: attempt, republication } = await official();
  if (!latest) return makeResponse("unavailable", t(lang, "دادهٔ رسمی تورم در دسترس نیست.", "Official CPI is unavailable."));
  const sources = [evidence({ name: "Statistical Center of Iran", url: latest.source_url },
    latest.publication_date, latest.verification)];
  let answer = cpiText(lang, latest, t(lang, "آخرین دورهٔ رسمی موجود در سامانه", "Latest official release held by this service"));
  if (republication && republication.period > latest.period) {
    answer += "\n" + cpiText(lang, republication, t(lang, "بازنشر ثانویه خبرگزاری مهر", "Secondary republication by Mehr News Agency"));
    sources.push(evidence({ name: "Mehr News Agency", url: republication.source_url },
      republication.publication_date ?? republication.publisher_published_at, "attributed_republication"));
  }
  if (attempt?.status === "unavailable") {
    answer += "\n" + t(lang, "آخرین دریافت مستقیم از مرکز آمار ناموفق بود.", "The last direct SCI check failed.");
  }
  return makeResponse(attempt?.status === "unavailable" ? "partial" : "answered", answer, sources);
}

function eventAnswer(lang, category) {
  const rows = events.filter(event => !category || event.category === category)
    .sort((a, b) => String(b.announced_date ?? b.announced_at).localeCompare(String(a.announced_date ?? a.announced_at)))
    .slice(0, 4);
  const lines = rows.flatMap(row => [`${row.announced_date ?? row.announced_at ?? "?"} · ${row.title}`, row.limitations]);
  const sources = rows.flatMap(row => row.supporting.map(source =>
    evidence({ name: source.publisher, url: source.url }, row.announced_date ?? row.announced_at, row.verification)));
  return makeResponse(rows.length ? "partial" : "unavailable", [
    t(lang, "از آرشیو گزینش‌شدهٔ رویدادها. تاریخ اعلام و تاریخ اجرا می‌توانند متفاوت باشند.",
      "From the curated event archive. Announcement and effective dates can differ."), ...lines,
  ].join("\n"), sources);
}

function purchasingAnswer(q, lang) {
  const amount = q.match(/(\d+(?:[٬,]\d{3})*(?:\.\d+)?)\s*(تومان|ریال|tomans?|rials?)/u);
  const rate = q.match(/(-?\d+(?:\.\d+)?)\s*(?:%|٪|درصد|percent)/u);
  if (!amount || !rate || number(rate[1]) <= -100 || number(amount[1]) > 1e14 || number(rate[1]) > 1e7) {
    return makeResponse("needs_input", t(lang, "مبلغ با واحد و نرخ تورم را بنویس. نمونه: قدرت خرید ۱۰۰۰۰۰۰ تومان با تورم ۲۵ درصد",
      "Supply an amount with units and an inflation rate. Example: purchasing power of 1000000 toman at 25 percent inflation"));
  }
  const value = number(amount[1]) / (1 + number(rate[1]) / 100);
  const unit = unitName(toman(amount[2]) ? "IRT" : "IRR", lang);
  return makeResponse("answered", t(lang, `ارزش واقعی در قیمت‌های دورهٔ پایه: ${num(value, lang)} ${unit}. محاسبه: مبلغ ÷ (۱ + نرخ تورم).`,
    `Real value in base-period prices: ${num(value, lang)} ${unit}. Calculation: amount ÷ (1 + inflation rate).`));
}

async function historyAnswer(intent, lang, history) {
  const days = await history();
  if (!days) return makeResponse("unavailable", t(lang, "خواندن تاریخچهٔ بازار فعلاً ممکن نیست.", "Market history could not be read."));
  const selected = intent.ids.length ? intent.ids : ["usd", "usdt", "gold-18k", "xau"];
  const q = intent.q ?? "";
  const lag = /پریروز|day before yesterday/u.test(q) ? 2
    : /دیروز|yesterday/u.test(q) ? 1 : /هفته\s*(?:ی )?(?:پیش|گذشته)|last week/u.test(q) ? 7 : 0;
  const explicitDay = q.match(/\b(20\d{2}-\d{2}-\d{2})\b/u)?.[1];
  const target = explicitDay ?? (lag ? tehranDay(Date.now() - lag * 86_400_000) : null);
  const latestRequested = !q || /تاریخچه|آرشیو|history/u.test(q) &&
    !/\d{4}|گذشته|پارسال|ماه پیش|last (?:year|month)/u.test(q);
  const day = target ? days.find(row => row.day === target) : latestRequested ? days.at(-1) : null;
  if (!day) return makeResponse("unavailable", t(lang,
    "برای تاریخ خواسته‌شده هنوز نمونهٔ زمان‌بندی‌شده در این آرشیو موجود نیست.", "This archive has no scheduled sample for the requested date."));
  const lines = [t(lang, `روز تهران ${day.day} · نمونهٔ زمان‌بندی‌شده`, `Tehran day ${day.day} · scheduled sample`)];
  const sources = [];
  for (const id of selected) {
    const quote = day.quotes[id];
    if (!quote) {
      lines.push(t(lang, `${quoteName(id, lang)}: دادهٔ تازه در نمونه نبود.`, `${quoteName(id, lang)}: no fresh sample.`));
      continue;
    }
    lines.push(quoteLine(lang, id, quote));
    sources.push(evidence(marketSources[quote.source], quote.publisher_updated_at, quote.kind));
  }
  return makeResponse(sources.length === selected.length ? "answered" : "partial", lines.join("\n"), sources);
}

export const isTradingStatusQuestion = question => route(question).type === "suspension";

export async function answerQuestion(question, sources) {
  const { lang } = question;
  const intent = route(question);
  if (["events", "unsupported"].includes(intent.type)) {
    const finance = financeReferenceAnswer(question.question, lang);
    if (finance) return finance;
  }
  switch (intent.type) {
    case "quotes": return marketAnswer(intent, lang, sources.market);
    case "cpi": return inflationAnswer(lang, sources.official);
    case "events": return eventAnswer(lang, intent.category);
    case "purchasing": return purchasingAnswer(intent.q, lang);
    case "report":
    case "history": return historyAnswer({ ids: [], ...intent }, lang, sources.history);
    case "convert": {
      const [, amount, from, to] = intent.conversion;
      const value = number(amount);
      if (value > 1e14) return makeResponse("needs_input", t(lang, "مبلغ خارج از دامنهٔ محاسبه است.", "The amount exceeds the calculation range."));
      const converted = toman(from) === toman(to) ? value : value * (toman(from) ? 10 : 0.1);
      return makeResponse("answered", `${num(converted, lang)} ${unitName(toman(to) ? "IRT" : "IRR", lang)}`);
    }
    case "cpi_history": return makeResponse("unavailable", t(lang,
      "این چت آرشیو کامل تورم رسمی را ندارد. می‌توانی آخرین دورهٔ موجود مرکز آمار را بپرسی.",
      "This chat lacks a full official CPI history. You can ask for the latest available SCI release."));
    case "forecast": return makeResponse("unavailable", t(lang,
      "برای این سؤال پیش‌بینی اعتبارسنجی‌شده یا ارزیابی شخصی در دسترس نیست. می‌توانی دادهٔ تازه و منبع آن را بپرسی.",
      "A validated forecast or personal evaluation is unavailable. Ask for the latest observation and its source."));
    case "suspension": {
      const archive = eventAnswer(lang, "usdt_suspension");
      const limit = t(lang,
        "نرخ برآوردی تتر، فعال بودن معاملات یک صرافی یا قیمت بازگشایی را ثابت نمی‌کند. برای بررسی بازگشایی به اعلامیهٔ زمان‌دار و معاملهٔ انجام‌شده در همان صرافی نیاز است.",
        "An indicative USDT quote does not establish venue activity or a reopening price. A timestamped venue notice and observed fills are needed.");
      return makeResponse("partial", limit + "\n" + archive.answer, archive.citations);
    }
    default: return makeResponse("needs_input", t(lang,
      "می‌توانی دربارهٔ قیمت ارز و طلا، تورم مرکز آمار، گزارش روزانه، رویدادها، تبدیل ریال و تومان یا قدرت خرید سؤال بپرسی.",
      "Ask about exchange rates, gold, SCI inflation, the daily report, economic events, rial/toman conversion, or purchasing power."));
  }
}
