import { equityAnswer } from "./equity-market.mjs";
import { parseBarrier } from "./chat-barrier.mjs";
import { barrierHorizons, barrierProbability, barrierVersion } from "./barrier-model.mjs";
import barrierValidation from "./barrier-validation.json" with {type:"json"};
import { dayLabel, dayKey } from "./prediction-core.mjs";
import { assetReferences } from "./assistant.mjs";
import { instruments } from "./market-data.mjs";
import { normalize } from "./persian.mjs";
import { targets, horizons } from "./prediction-core.mjs";
import { eventContext } from "./prediction-context.mjs";
import { forecastQuery } from "./prediction-query.mjs";
import { compactPrediction } from "./prediction-service.mjs";

const clockWords = [
  ["minutes", /(?:دقایق|دقیقه|minute)/u],
  [3, /(?:(?:سه|3)\s*روز|three[ -]days?|3d\b)/u],
  [7, /(?:هفت(?:ه|ۀ)\s*(?:ی\s*)?(?:بعد|اینده|آینده|دیگه|دیگر)|یک هفته|(?:هفت|7)\s*روز|next week|(?:one|a) week|seven[ -]days?|\b7[ -]days?|7d\b)/u],
  [14, /(?:(?:دو|2)\s*هفته|(?:چهارده|14)\s*روز|two[ -]weeks?|14d\b)/u],
  ["3mo", /(?:(?:سه|3)\s*ماه|three[ -]months?|quarter ahead)/u],
  ["6mo", /(?:(?:شش|6)\s*ماه|نیم\s*سال|six[ -]months?|half a year)/u],
  ["2y", /(?:(?:دو|2)\s*سال|two[ -]years?)/u],
  ["1y", /(?:سال\s*(?:بعد|آینده|اینده)|(?:یک|1)\s*سال|next year|one[ -]year)/u],
  [30, /(?:ماه\s*(?:بعد|آینده|اینده)|(?:یک|1)\s*ماه|(?:سی|30)\s*روز|next month|one month|30d\b)/u],
  [1, /(?:فردا|فردآ|روز بعد|یک روز|1\s*روز|24\s*(?:ساعت|h)|tomorrow|next day|one[ -]day|24[ -]hours?)/u],
  ["hours", /(?:چند ساعت|ساعت\s*(?:دیگه|دیگر|آینده|بعد)|[1-9]\s*hours?\b|hourly|intraday)/u],
];

const conditional = /(?:^|\s)(?:اگه|اگر|فرض کن|به فرض|چنانچه|if|assuming|suppose)/iu;
const horizonOf = text => clockWords.find(([, pattern]) => pattern.test(text))?.[0] ??
  (/(?:(?:روز|ماه|سال)\s*(?:آینده|دیگه|دیگر|بعد)|\d+\s*(?:days?|months?|years?))/u.test(text) ? "other" : null);
const future = /پیش\s*ب[یي]ن|چشم\s*انداز|تخمین آینده|\bforecast|\bpredict|\boutlook/u;
const past = /(?:هفته|روز|ماه|سال|ساعت)\s*(?:پیش|گذشته)|دیروز|\b(?:ago|yesterday)\b/u;
const why = /^(?:و )?(?:چرا|چطور حساب کردی|علتش چیه|why|how did you calculate)[؟? .]*$/u;
const compare = /مقایسه|قیاس|\bcompare\b/u;

function turn(question) {
  const text = normalize(question.toLowerCase())
    .replace(/[\u064b-\u065f\u0670\u200d]/g, "").replace(/(\p{L})\1{2,}/gu, "$1");
  const assets = assetReferences(text);
  const horizon = past.test(text) ? null : horizonOf(text);
  return { text, assets, horizon };
}

function previousTopic(history, context, saved) {
  if (Array.isArray(saved?.assets) && saved.assets.length <= 3 &&
      saved.assets.every(asset => Object.hasOwn(instruments, asset)) &&
      (saved.horizon === null || [...horizons, "minutes", "hours", "3mo", "6mo", "1y", "2y", "other"].includes(saved.horizon))) {
    return { assets:[...new Set(saved.assets)], horizon:saved.horizon };
  }
  let assets = context ? [context] : [];
  let previousHorizon = null;
  for (const item of history) {
    const previous = turn(item.question);
    if (previous.assets.length) assets = compare.test(previous.text)
      ? [...new Set([...assets, ...previous.assets])] : previous.assets;
    if (previous.horizon !== null) previousHorizon = previous.horizon;
    else if (previous.assets.length && !compare.test(previous.text) &&
        !conditional.test(previous.text) && !future.test(previous.text)) previousHorizon = null;
  }
  return { assets, horizon:previousHorizon };
}

export function forecastIntent(question, history = [], context = null, saved = null) {
  const { assets, horizon:previousHorizon } = previousTopic(history, context, saved);
  const current = turn(question);
  const barrier = parseBarrier(current.text);
  const scenario = conditional.test(current.text) && !barrier;
  const comparing = compare.test(current.text) && previousHorizon !== null;
  const explaining = why.test(current.text) && previousHorizon !== null;
  const probabilityFollowup = /^(?:و )?(?:احتمالش چقدره|احتمال افزایش چقدره|چند درصد احتمال داره|how likely)[؟? .]*$/u.test(current.text);
  const horizon = current.horizon ?? (comparing || explaining || scenario || probabilityFollowup || barrier ? previousHorizon : null);
  if (horizon === null && !barrier && !future.test(current.text)) return null;
  // a numbered calculation or a conditional shock is not a price forecast
  if (!assets.length && !current.assets.length && !barrier && !future.test(current.text) &&
      !/قیمت|نرخ|ارز|تورم|\bprice|\brate|\binflation/.test(current.text)) return null;
  if (scenario) return null;
  if (past.test(current.text) && !future.test(current.text)) return null;
  const selected = comparing ? [...new Set([...assets, ...current.assets])] :
    current.assets.length ? current.assets : assets;
  return { assets: selected.slice(0, 3), horizon, explaining, barrier };
}

export async function currentPrediction(archive, target, horizon, threshold = null) {
  if (!targets.includes(target) || !horizons.includes(horizon)) return { status:"unavailable", reason:"unsupported_model" };
  const query = () => forecastQuery(new URLSearchParams({ target, horizon: horizon === 1 ? "24h" : horizon + "d" }));
  const compact = row => {
    const result = compactPrediction(row);
    if (threshold === null || result.status !== "experimental") return result;
    const validation = barrierValidation.results[target]?.[horizon];
    const distribution = row.barrier_distribution;
    const crossing = validation && distribution?.version === barrierVersion && barrierValidation.source_model === row.model
      ? barrierProbability({ ratios:distribution.ratios, validation }, threshold, row.features.level) : null;
    return { ...result, crossing, crossing_evidence:row.barrier_evidence ?? row.evidence };
  };
  const cached = await archive("/lookup-prediction", query());
  const needsBarrier = threshold !== null && barrierHorizons.includes(horizon) && !Object.hasOwn(cached, "barrier_distribution");
  if (cached.status === "experimental" && !needsBarrier &&
      (Object.hasOwn(cached, "direction_probability") || ![1, 3, 7].includes(horizon))) return compact(cached);
  const update = await archive("/update-prediction", { target }).catch(() => null);
  if (!update && cached.status === "experimental") return compact(cached);
  if (!update) return { status:"unavailable", reason:"archive_unavailable" };
  if (update.status !== "issued") return { status:"unavailable", reason:update.reason ?? "no_fresh_issue" };
  return compact(await archive("/lookup-prediction", query()));
}

const missing = {
  insufficient_contiguous_history: ["در سری روزانهٔ منبع، داده‌های پیوستهٔ کافی برای پنجرهٔ مدل وجود ندارد.", "The source lacks a continuous daily window for this model."],
  stale_vintage: ["آخرین نسخهٔ قابل استفادهٔ دادهٔ روزانه به‌روز نیست.", "The latest usable daily data vintage is stale."],
  unsupported_model: ["مدل آزموده‌شده‌ای برای این دارایی وجود ندارد.", "This asset has no tested forecasting model."],
  archive_unavailable: ["بایگانی مدل فعلاً در دسترس نیست.", "The model archive is temporarily unavailable."],
};

export function conversationTopic(question, history, context, saved) {
  const prior = previousTopic(history, context, saved);
  const intent = forecastIntent(question, history, context, saved);
  if (intent) return { assets:intent.assets, horizon:intent.horizon };
  const current = turn(question);
  if (!current.assets.length || conditional.test(current.text)) return prior;
  return { assets:current.assets.slice(0, 3), horizon:null };
}

export async function forecastAnswer(question, lang, sources, history = [], context = null, saved = null) {
  const intent = forecastIntent(question, history, context, saved);
  const fa = lang === "fa";
  const t = (faText, enText) => fa ? faText : enText;
  const base = { method:"forecast_analysis", context:null, citations:[] };
  const { text } = turn(question);
  if (conditional.test(text) && !intent?.barrier) {
    const intervention = /تزریق|عرضه.*ارز|مداخل[هۀ]|interven|fx supply/u.test(text);
    const reopening = /بازگشایی|باز شه|باز بش|از سر.*معامل|reopen|resum/u.test(text);
    if (!intervention && !reopening) return null;
    const scenario = intervention ?
      t("اگر عرضهٔ ارز واقعاً افزایش یابد و پایدار بماند، فشار کوتاه‌مدت بر دلار و تتر می‌تواند کمتر شود. اثر به حجم عرضه، تقاضای جذب‌نشده و دوام مداخله بستگی دارد. شکاف دلار و تتر پس از اعلام، همراه با زمان و حجم معاملات، معیار آزمون این فرض است.",
        "Sustained additional FX supply could ease short-term pressure on USD and USDT. The effect depends on size, unmet demand and duration. Test this by monitoring the USD–USDT premium with timestamped transaction volumes.") :
      t("اگر معاملات دوباره باز شوند، سفارش‌های انباشته می‌توانند جهش اولیه و فاصلهٔ خرید و فروش ایجاد کنند. برای تعیین جهت حرکت، اطلاعیهٔ رسمی محل معامله، عمق دفتر سفارش و معاملات انجام‌شده بعد از بازگشایی لازم است.",
        "If trading reopens, queued orders can cause an opening jump and a wide spread. Establish direction from a verified venue notice, order-book depth and actual post-reopening fills.");
    return { ...base, status:"partial", answer:scenario + "\n\n" + t("این تحلیل مشروط است. اثر عددی رویداد در مدل آزموده نشده است.",
      "This is a conditional analysis. The model has no validated numerical event effect.") };
  }
  if (!intent) return null;
  if (!intent.assets.length || intent.horizon === null) return { ...base, status:"needs_input", answer:
    intent.assets.length ? t("برای چه بازه‌ای پیش‌بینی می‌خواهید؟ مثلاً فردا یا یک هفتهٔ دیگر.", "What horizon do you want, for example tomorrow or one week ahead?") :
      t("پیش‌بینی کدام دارایی را می‌خواهید؟ مثلاً دلار، تتر یا طلای ۱۸ عیار.", "Which asset do you want to forecast, for instance USD, USDT or 18K gold?") };
  if (intent.barrier?.status === "invalid") return { ...base, status:"needs_input", answer:
    t("برای محاسبهٔ احتمال عبور، یک مبلغ مشخص با واحد وارد کنید؛ مثلاً ۳۱۰ هزار تومان.",
      "Enter one threshold with its unit, for example 310,000 tomans.") };
  if (intent.barrier?.status === "different_event" || (intent.barrier && !barrierHorizons.includes(intent.horizon))) {
    return { ...base, status:"partial", answer:t("مدل احتمال عبورِ میانگین روزانه در یکی از روزهای بازه را برای افق‌های ۱، ۳ و ۷ روز حساب می‌کند. برای رخداد یا افق درخواستی دادهٔ آزموده‌شده کافی ندارم.",
      "The model evaluates a crossing by any UTC daily mean over 1, 3 or 7 days. There is insufficient validation for the requested event or horizon.") };
  }
  if (!horizons.includes(intent.horizon)) {
    const short = ["minutes", "hours"].includes(intent.horizon);
    return { ...base, status:"partial", answer: short ?
      t("برای پیش‌بینی درون‌روزی، سری پیوستهٔ معاملات و نقدشوندگی با زمان دقیق و مدل آزموده‌شده لازم است. مدل موجود میانگین روزانهٔ UTC را برآورد می‌کند.",
        "Intraday forecasts need a continuous timestamped series of trades and liquidity and a tested model. The current model estimates UTC daily averages.") :
      t("برای این افق، برآورد عددی آزموده‌شده ندارم. افزایش عرضهٔ پایدار ارز می‌تواند فشار کوتاه‌مدت بر نرخ را کم کند. اگر رشد نقدینگی و شکاف تورمی پابرجا بمانند، دوام این اثر معلوم نیست. برای محاسبهٔ سناریوی قدرت خرید، مبلغ و نرخ تورم فرضی را مشخص کنید.",
        "There is no validated price model for this horizon. Sustained FX supply can ease near-term depreciation pressure. Its persistence depends on monetary growth and inflation differentials. Provide an amount and assumed inflation rate to calculate a purchasing-power scenario.") };
  }

  const equity = !intent.barrier && /بورس|شاخص کل|\btedpix\b/u.test(text)
    ? equityAnswer(question, lang, new Date(), sources).catch(()=>null) : null;
  const quotes = intent.barrier ? null : Promise.resolve().then(() => sources.market()).catch(() => null);
  const records = await Promise.all(intent.assets.map(async target => {
    try { return await sources.prediction(target, intent.horizon, intent.barrier?.threshold ?? null); }
    catch { return { status:"unavailable", reason:"archive_unavailable" }; }
  }));
  const state = await quotes;
  const citations = new Map();
  let successful = 0;
  const format = value => new Intl.NumberFormat(lang, { maximumFractionDigits:0 }).format(value);
  const sections = records.map((row, i) => {
    const target = intent.assets[i];
    const label = instruments[target]?.[fa ? 1 : 0] ?? target;
    if (row.status !== "experimental") {
      const [reasonFa, reasonEn] = missing[row.reason] ??
        ["دریافت دادهٔ تاریخی معتبر و صدور پیش‌بینی تازه موفق نشد.", "Fresh issuance and validation of the historical source did not succeed."];
      return "**" + label + "**\n" + t(reasonFa, reasonEn);
    }
    const unit = fa ? (target === "gold-18k" ? "تومان برای هر گرم" : "تومان") : row.evidence.unit;
    if (intent.barrier) {
      const evidence = row.crossing_evidence ?? row.evidence;
      citations.set(evidence.url, { name:"NerkhAra", url:evidence.url, published_at:evidence.generated });
      const price = new Intl.NumberFormat(lang, { maximumFractionDigits:2 }).format(intent.barrier.threshold) + " " + unit;
      if (!row.crossing) return "**" + label + "**\n\n" + t(
        "برای اعلام درصد عبور از " + price + " در این افق، شواهد آزمون تاریخی کافی نیست.",
        "There is insufficient historical validation for an exceedance probability at " + price + " over this horizon.");
      successful++;
      const probability = new Intl.NumberFormat(lang, { style:"percent", maximumFractionDigits:0 }).format(row.crossing.value);
      const from = dayLabel(dayKey(row.target_day) - row.horizon_days + 1);
      return "**" + label + "**\n\n" + t(
        "احتمال برآوردی عبور از **" + price + "**: حدود **" + probability + "**.",
        "Estimated chance of exceeding **" + price + "**: about **" + probability + "**.") + "\n\n" + t(
        "رخداد: در دست‌کم یکی از روزهای " + from + " تا " + row.target_day + " (UTC)، میانگین روزانه بالاتر از این مبلغ باشد. برآورد بر پایهٔ " +
          format(row.crossing.windows) + " پنجرهٔ تاریخی و آزمون جداگانه روی " + format(row.crossing.holdout) + " نمونهٔ غیرهم‌پوشان است.",
        "Event: a UTC daily average exceeds this amount on at least one day from " + from + " through " + row.target_day +
          ". The estimate uses " + format(row.crossing.windows) + " historical windows and a separate check on " +
          format(row.crossing.holdout) + " non-overlapping cases.");
    }
    successful++;
    const quote = state?.quotes[target];
    const driver = row.regime === "higher" ? t("نوسان بالاتر", "higher volatility") : t("نوسان پایین‌تر", "lower volatility");
    const historySource = { name:"NerkhAra", url:row.evidence.url, published_at:row.evidence.generated };
    citations.set(historySource.url, historySource);
    const relative = row.model_mae <= row.baseline_mae ?
      t("خطای میانگین مدل برابر یا کمتر از قیمت ثابت بود.", "The model's mean absolute error was at or below persistence.") :
      t("قیمت ثابت در آزمون تاریخی خطای کمتری داشت.", "Persistence had lower historical error.");
    const events = eventContext(target, Date.parse(row.evidence.retrieved_at)).slice(0, 2);
    for (const event of events) for (const source of event.sources.slice(0, 1))
      citations.set(source.url, { name:source.authority ?? event.category, url:source.url, published_at:event.announced });
    const percentage = new Intl.NumberFormat(lang, { style:"percent", maximumFractionDigits:0 });
    const probability = row.direction_probability;
    return ["**" + label + "**",
      t("افق " + format(row.horizon_days) + " روز؛ میانگین روز UTC " + row.target_day,
        format(row.horizon_days) + "-day horizon · UTC daily average for " + row.target_day),
      quote && quote.unit === "IRT" ? t("مرجع بازار: " + format(quote.value) + " " + unit + " · " + quote.publisher_updated_at + (quote.stale ? " · قدیمی" : ""),
        "Indicative quote: " + format(quote.value) + " " + unit + " · " + quote.publisher_updated_at + (quote.stale ? " · stale" : "")) : "",
      t("برآورد آزمایشی: ", "Experimental estimate: ") + format(row.point) + " " + unit,
      t("پایهٔ مدل: ", "Model reference: ") + format(row.reference) + " " + unit + " · " + row.evidence.origin_day + " UTC",
      t("رژیم ", "Regime: ") + driver + ". " + relative,
      t("میانگین خطای مطلق تاریخی مدل / قیمت ثابت: ", "Historical MAE, model / persistence: ") +
        format(row.model_mae) + " / " + format(row.baseline_mae) + " " + unit,
      probability ? t("احتمال برآوردی بالاتر بودن میانگین روز هدف از پایهٔ مدل: ", "Estimated chance that the target daily average exceeds the model reference: ") +
        percentage.format(probability.up) + ". " +
        t("در آزمون تاریخیِ جداگانه، میانگین احتمال و فراوانی واقعی افزایش به‌ترتیب ", "On the historical holdout, average predicted probability and observed frequency were ") +
        percentage.format(probability.validation.mean) + " / " + percentage.format(probability.validation.frequency) +
        " (n=" + format(probability.validation.n) + ")." :
        t("برای احتمال عددی حرکت قیمت در این افق، اعتبارسنجی کافی ندارم.", "This horizon lacks adequate validation for a numerical direction probability."),
      intent.explaining ? t("مدل میانگین‌های روزانه، بازده اخیر و نوسان را با قیمت ثابت و مدل‌های رقیب مقایسه می‌کند.",
        "The model compares daily averages, recent returns and volatility with persistence and other candidates.") : "",
      events.length ? t("رویدادهای مرتبط در آرشیو: ", "Related archived events: ") +
        events.map(event => event.announced + " (" + event.category + ")").join("، ") : "",
      t("تغییر دسترسی به معاملات، روش منبع یا رژیم بازار می‌تواند برآورد را نامعتبر کند.", "Changes in trading access, source methodology or market regime can invalidate this estimate."),
      t("شناسهٔ ثبت: ", "Recorded issue: ") + row.id.split(":").slice(0, 3).join(":")].filter(Boolean).join("\n\n");
  });
  const otherMarket = await equity;
  if (otherMarket?.citations.length) {
    for (const source of otherMarket.citations) citations.set(source.url,source);
    sections.push(otherMarket.answer);
  }
  return { ...base, status: successful === records.length ? "answered" : "partial", answer:sections.join("\n\n"), citations:[...citations.values()] };
}
