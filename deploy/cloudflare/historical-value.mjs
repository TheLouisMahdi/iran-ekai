import { months, normalize } from "./persian.mjs";
import { tehranDay } from "./market-quotes.mjs";
import { dayKey, dayLabel, dayMs, historyUrl } from "./prediction-core.mjs";
import { getPriceHistory } from "./prediction-service.mjs";

const words = { یک:1, دو:2, سه:3, چهار:4, پنج:5, شش:6, هفت:7, هشت:8, نه:9, ده:10, بیست:20, سی:30,
  چهل:40, پنجاه:50, صد:100, دویست:200, سیصد:300, چهارصد:400, پانصد:500, پونصد:500, پانسد:500,
  ششصد:600, هفتصد:700, هشتصد:800, نهصد:900 };
const scale = { هزار:1e3, میلیون:1e6, میلیارد:1e9, thousand:1e3, million:1e6, billion:1e9, k:1e3, m:1e6 };
const word = Object.keys(words).join("|");
const atom = "(?<atom>" + /\d+(?:[,٬]\d{3})*(?:\.\d+)?/.source + "|" + word + ")";
const amounts = new RegExp(/(?<![\p{L}\d])/.source + atom +
  /(?![\p{L}\d])\s*(?:(?<scale>میلیارد|میلیون|هزار|thousand|million|billion|[km])(?![\p{L}\d]))?(?:\s*(?<unit>تومان|تومن|ریال|tomans?|rials?|irt|irr)(?![\p{L}\d]))?/.source, "giu");
const tail = new RegExp(/^\s*(?:و\s+)?/.source + "(?<tail>" + /\d{1,3}/.source + "|" + word + ")" +
  /(?![\p{L}\d])\s*(?:هزار(?![\p{L}\d]))?(?:\s*(?<unit>تومان|تومن|ریال)(?![\p{L}\d]))?/.source, "u");
const daily = /هر روز|روزی|روزانه|per day|every day|daily/u;
const numeric = raw => words[raw] ?? Number(raw.replace(/[,٬]/g, ""));

export function moneyMentions(text) {
  const result = [];
  let end = 0;
  for (const match of text.matchAll(amounts)) {
    if (match.index < end || (!match.groups.scale && !match.groups.unit)) continue;
    let { atom, scale: magnitude, unit } = match.groups;
    let value = numeric(atom) * (scale[magnitude] ?? 1);
    end = match.index + match[0].length;
    // Accept the colloquial omission of «هزار» in «یک میلیون و پونصد».
    const extra = !unit && magnitude === "میلیون" ? text.slice(end).match(tail) : null;
    if (extra) {
      value += numeric(extra.groups.tail) * 1_000;
      unit = extra.groups.unit ?? unit;
      end += extra[0].length;
    }
    if (/^(?:ریال|rials?|irr)$/u.test(unit ?? "")) value /= 10;
    if (value > 0 && value <= 1e12) result.push({ value, start:match.index, end });
  }
  return result;
}

const persianDate = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
  timeZone:"UTC", month:"numeric", day:"numeric",
});
function persianDay(day) {
  return Object.fromEntries(persianDate.formatToParts(day * dayMs)
    .filter(part => part.type !== "literal").map(part => [part.type, Number(part.value)]));
}

function monthEarlier(day) {
  const current = persianDay(day);
  const month = current.month === 1 ? 12 : current.month - 1;
  for (let start = day - 1; start >= day - 33; start--) {
    const candidate = persianDay(start);
    if (candidate.month === month && candidate.day <= current.day) return start;
  }
}

export function historicalValueIntent(question, now = Date.now()) {
  const text = normalize(question.toLowerCase());
  const month = /ماه\s*(?:ِ\s*)?(?:پیش|قبل|گذشته)|last month|(?:a|one) month ago/u.test(text);
  const days = text.match(/(?:^|\s)(\d{1,2})\s*(?:روز\s*(?:پیش|قبل|گذشته)|days? ago)/u);
  const week = /هفته\s*(?:ی\s*)?(?:پیش|قبل|گذشته)|last week|(?:a|one) week ago/u.test(text);
  const date = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/u);
  const inflation = /تورم|قدرت خرید|inflation|purchasing power/u.test(text);
  const fx = /ارزش دلاری|ارزش.*به دلار|چند دلار|تبدیل.*دلار|\b(?:dollar value|in dollars|worth in usd)\b/u.test(text);
  if (!fx || (!month && !week && !days && !date)) return null;
  const to = dayKey(tehranDay(now));
  const from = date ? dayKey(date[1]) : days ? to - Number(days[1]) : week ? to - 7 : monthEarlier(to);
  if (!Number.isInteger(from) || (date && dayLabel(from) !== date[1]) || to - from < 1 || to - from > 365) {
    return { status:"invalid_date" };
  }

  const marker = text.match(daily);
  const mentions = moneyMentions(text);
  const dailyPay = marker && (mentions.find(item => item.start >= marker.index && item.start - marker.index <= 18) ??
    mentions.find(item => item.end <= marker.index && marker.index - item.end <= 4));
  const totals = [...new Set(mentions.filter(item => item !== dailyPay).map(item => item.value))];
  if (totals.length > 1) return { status:"ambiguous_amount" };
  const wages = dailyPay && dailyPay.value * (to - from);
  const amount = totals[0] ?? wages;
  return amount > 0 ? { status:"ready", from, to, inflation, amount, dailyPay:dailyPay?.value, wages } : { status:"missing_amount" };
}

export async function historicalValueAnswer(question, lang, sources, now = Date.now()) {
  const intent = historicalValueIntent(question, now);
  if (!intent) return null;
  const fa = lang === "fa";
  const t = (persian, english) => fa ? persian : english;
  const base = { method:"economic_calculation", citations:[], context:null };
  if (intent.status !== "ready") {
    const prompts = {
      invalid_date:t("تاریخ شروع را مشخص کنید. مقایسه تا امروز برای بازهٔ حداکثر یک‌ساله در دسترس است.",
        "Specify the start date. The comparison covers up to one year ending today."),
      ambiguous_amount:t("دو مبلغ متفاوت پیدا کردم. برای مقایسهٔ یک مبلغ ثابت، کدام را حساب کنم؟",
        "I found two different amounts. Which fixed amount should I compare?"),
      missing_amount:t("مبلغ را به تومان یا ریال بنویسید.", "Enter the amount in tomans or rials."),
    };
    return { ...base, status:"needs_input", answer:prompts[intent.status] };
  }
  const { amount, from, to, inflation, dailyPay, wages } = intent;
  const [series, market, official] = await Promise.all([
    Promise.resolve().then(() => (sources.priceHistory ?? getPriceHistory)("usd")).then(result => result.series).catch(() => null),
    Promise.resolve().then(() => sources.market()).catch(() => null),
    inflation ? Promise.resolve().then(() => sources.official()).catch(() => null) : null,
  ]);
  const format = (n, digits = 0) => new Intl.NumberFormat(lang, {maximumFractionDigits:digits}).format(n);
  const date = new Intl.DateTimeFormat(fa ? "fa-IR" : "en-GB", {
    timeZone:"UTC", year:"numeric", month:"long", day:"numeric",
  });
  const showDay = day => date.format(day * dayMs);
  const toman = n => format(n, 2) + t(" تومان", " tomans");
  const dollar = n => format(n, 4) + t(" دلار", " USD");
  const lines = [];
  if (dailyPay) {
    lines.push(t(format(to - from) + " پرداخت روزانهٔ " + toman(dailyPay) + " از روز بعد از شروع تا امروز، جمعاً **" + toman(wages) + "** است.",
      format(to - from) + " daily payments of " + toman(dailyPay) + " from the day after the start through today total **" + toman(wages) + "**."));
  }
  const citations = [];
  if (series) citations.push({ name:"NerkhAra", url:historyUrl("usd"), published_at:series.generated });
  const before = series?.prices.get(from);
  const quote = market?.quotes?.usd;
  const clock = Date.parse(quote?.publisher_updated_at);
  const live = quote?.unit === "IRT" && quote.stale === false && Number.isFinite(quote.value) && quote.value > 0 &&
    Number.isFinite(clock) && tehranDay(clock) === dayLabel(to);
  const lastDay = series ? [...series.prices.keys()].filter(day => day <= to).at(-1) : null;
  const after = live ? quote.value : series?.prices.get(lastDay);
  if (live) citations.push({ name:"NerkhAra · " + t("نرخ روز", "latest quote"),
    url:"https://nerkhara.com/api/v1/latest/usd.json", published_at:quote.publisher_updated_at });
  let status = "answered";
  if (before && after && (live || lastDay > from)) {
    const olderValue = amount / before;
    const latestValue = amount / after;
    const label = live ? t("نرخ روز", "latest quote") : t("میانگین روزانهٔ UTC", "UTC daily average");
    lines.push(t("**ارزش دلاریِ " + toman(amount) + "**", "**USD value of " + toman(amount) + "**"),
      "- " + showDay(from) + t("، میانگین روزانهٔ UTC ", ", UTC daily average ") + toman(before) + t(" برای هر دلار", " per USD") + " → **" + dollar(olderValue) + "**",
      "- " + showDay(live ? to : lastDay) + "، " + label + " " + toman(after) + t(" برای هر دلار", " per USD") + " → **" + dollar(latestValue) + "**",
      t("تغییر ارزش دلاری **" + dollar(latestValue - olderValue) + "** (" + format((latestValue / olderValue - 1) * 100, 1) + "٪) است. هر تبدیل از تقسیم مبلغ بر نرخ دلار به دست می‌آید.",
        "USD value changed by **" + dollar(latestValue - olderValue) + "** (" + format((latestValue / olderValue - 1) * 100, 1) + "%). Each conversion divides the amount by the exchange rate."));
    if (!live) status = "partial";
  } else {
    status = "partial";
    lines.push(t("برای مقایسهٔ دلاری، نرخ معتبر هر دو تاریخ لازم است. دادهٔ کافی برای " + (!before ? showDay(from) : showDay(to)) + " در دسترس نبود.",
      "The USD comparison needs both observations. A usable observation was missing for " + (!before ? showDay(from) : showDay(to)) + "."));
  }

  if (inflation) {
    const latest = official?.latest;
    const rate = Number(latest?.monthly_percent);
    if (latest?.source_url && latest.monthly_percent != null && /^\d{4}-(?:0[1-9]|1[0-2])$/u.test(latest.period ?? "") && Number.isFinite(rate) && rate > -100) {
      const [year, month] = latest.period.split("-").map(Number);
      const period = fa ? months[month - 1] + " " + format(year).replace(/[٬,]/g, "") : latest.period + " Solar Hijri";
      const real = amount / (1 + rate / 100);
      lines.push(t("**قدرت خرید داخل ایران**", "**Purchasing power in Iran**"),
        t("آخرین تورم ماهانهٔ رسمیِ موجود در سامانه برای " + period + "، **" + format(rate, 2) +
          "٪** است. اگر همین نرخ را برای یک ماه فرض کنیم، قدرت خرید " + toman(amount) + " به قیمت‌های پیش از آن ماه حدود **" +
          toman(Math.round(real)) + "** می‌شود. این محاسبه برای بازهٔ درخواستی یک سناریو است.",
          "The latest official monthly CPI change held in the service is **" + format(rate, 2) + "%** for " + period +
          ". At that rate for one month, " + toman(amount) + " has purchasing power of about **" + toman(Math.round(real)) +
          "** in prior-month prices. This is a scenario for the requested dates."));
      citations.push({ name:t("مرکز آمار ایران", "Statistical Center of Iran"), url:latest.source_url, published_at:latest.publication_date });
    } else {
      status = "partial";
      lines.push(t("نرخ ماهانهٔ رسمیِ قابل استناد در دسترس نبود؛ قدرت خرید داخلی محاسبه نشد.",
        "A verified monthly CPI rate was unavailable, so domestic purchasing power could not be calculated."));
    }
  }
  return { ...base, status, answer:lines.join("\n\n"), citations };
}
