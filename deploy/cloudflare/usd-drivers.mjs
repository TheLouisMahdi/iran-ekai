import study from "../../evidence/usd-driver-backtest.json" with {type:"json"};
import { dayKey, dayLabel, dayMs } from "./prediction-core.mjs";
import { getPriceHistory } from "./prediction-service.mjs";
import { download, sha256 } from "./retrieval.mjs";

const remittanceApi = study.sources["aed-remittance"].url.replace("order_dir=asc", "order_dir=desc") + "&start=0&length=14";
const evidence = [
  {name:"iran'eka'i · Tehran USD historical driver screen", url:"https://github.com/TheLouisMahdi/iran-ekai/blob/main/evidence/usd-driver-backtest.json", kind:"latest_only_archive"},
  {name:"نرخ‌آرا · دلار آزاد", url:study.sources.usd.url, kind:"indicative_utc_daily_mean"},
  {name:"TGJU · حوالهٔ درهم", url:"https://www.tgju.org/profile/transfer_aed/history", kind:"indicative_daily_close"},
  {name:"Laudati & Pesaran · Effects of sanctions", url:"https://doi.org/10.1002/jae.2947", kind:"quarterly_economic_study"},
  {name:"Federal Reserve · Nominal Broad Dollar Index", url:"https://fred.stlouisfed.org/series/DTWEXBGS", kind:"global_index"},
  {name:"EIA · Brent spot", url:study.sources["eia-brent"].url, kind:"global_price"},
];

export function matchedRemittanceWindow(payload, prices, through) {
  if (!Array.isArray(payload?.data) || payload.data.length > 14) throw Error("invalid_remittance_history");
  const closes = new Map();
  for (const row of payload.data) {
    const label = typeof row?.[6] === "string" ? row[6].replaceAll("/", "-") : "";
    const day = dayKey(label);
    const close = typeof row?.[3] === "string" && /^[0-9,]+$/.test(row[3]) ? Number(row[3].replaceAll(",", "")) / 10 : NaN;
    const open = Number(String(row?.[0] ?? "").replaceAll(",", ""));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(label) || !Number.isInteger(day) ||
        dayLabel(day) !== label || !(close > 0 && open > 0)) continue;
    if (closes.has(day)) throw Error("duplicate_remittance_day");
    if (day <= through && prices.has(day)) closes.set(day, close);
  }
  const [latest, previous] = [...closes.keys()].sort((a,b) => b-a);
  if (previous === undefined || through-latest > 3 || latest-previous > 4) return null;
  const difference = (value, before) => (value / before - 1) * 100;
  return {
    from: dayLabel(previous), to: dayLabel(latest),
    usd_daily_mean_toman: prices.get(latest), aed_remittance_close_toman: closes.get(latest),
    usd_change_pct: difference(prices.get(latest), prices.get(previous)),
    aed_remittance_change_pct: difference(closes.get(latest), closes.get(previous)),
  };
}

export async function usdDriverEvidence({ recent = false } = {}, now = new Date()) {
  const data = {
    scope: study.target, vintage: study.vintage, causal_attribution: false,
    remittance: {status:"research_candidate", daily_move:study.results.aed_remittance_daily_move,
      weekly_move:study.results.aed_remittance_weekly_move, combined:study.results.aed_remittance_move},
    tested: Object.keys(study.results),
    other_factors: "Sanctions, actual oil-export receipts and settlement access, inflation and liquidity are separate economic hypotheses. This daily screen did not test them.",
  };
  if (!recent) return { data, evidence };
  try {
    const [usd, aed] = await Promise.all([
      getPriceHistory("usd"),
      download(remittanceApi, 48_000, 4500, /^application\/json\b/i),
    ]);
    const through = Math.min(Math.floor(now.getTime()/dayMs), Math.floor(Date.parse(usd.series.generated)/dayMs))-1;
    data.recent = matchedRemittanceWindow(JSON.parse(new TextDecoder().decode(aed)), usd.series.prices, through);
    if (data.recent) {
      const retrieved_at = new Date().toISOString();
      return { data, evidence:[
        ...evidence.filter((_,index) => index !== 1 && index !== 2),
        {...evidence[1], retrieved_at:new Date(usd.received).toISOString(), payload_sha256:usd.digest},
        {...evidence[2], url:remittanceApi, retrieved_at, payload_sha256:await sha256(aed)},
      ] };
    }
  } catch {
    data.recent = null;
  }
  return { data, evidence };
}

const number = (value, lang, decimals=0) => new Intl.NumberFormat(lang === "fa" ? "fa-IR" : "en", {
  maximumFractionDigits:decimals,
}).format(value);
const percent = (value, lang) => new Intl.NumberFormat(lang === "fa" ? "fa-IR" : "en", {
  style:"percent", maximumFractionDigits:2, signDisplay:"exceptZero",
}).format(value / 100);

export async function usdDriversAnswer(question, lang) {
  const usd = /دلار|\b(?:dollar|usd)\b/iu;
  const driver = /عامل|علت|دلیل|(?:تأ|تا)ثیر|اثر|محرک|باعث|جلوتر|پیش[‌ -]?رو|\b(?:drivers?|lead|drives?|factors?|caus\w*)\b/iu;
  const evidenceQuestion = /هفته|فردا|ماه|پیش[‌ -]?بینی|تاریخ|بررسی|آزمون|حرکت|درهم|چه چیز|کدام|روز[‌ ]بعد|\b(?:histor\w*|backtest|next|today|dirham)\b/iu;
  const globalOnly = /شاخص(?: جهانی)? دلار آمریکا|شاخص جهانی دلار|\b(?:dxy|(?:global|broad|u\.s\.) dollar index)\b/iu.test(question) &&
    !/ایران|تهران|دلار آزاد|تومان|\b(?:tehran|iran|rial|toman|free-market)\b/iu.test(question);
  if (globalOnly || !usd.test(question) || !driver.test(question) || !evidenceQuestion.test(question) ||
      /احتمال|قیمت.{0,15}چند|پیش[‌ ]?بینی.{0,15}کن|\b(?:probability|odds|chance)\b/iu.test(question)) return null;
  const recent = /امروز|فعلی|الان|آخرین|\b(?:today|current|latest)\b/iu.test(question);
  const {data, evidence:citations} = await usdDriverEvidence({recent});
  const latest = data.remittance.daily_move[1].at(-1);
  const losses = latest.mae_toman;
  const f = value => number(value, lang);
  const isPersian = lang === "fa";
  const year = new Intl.NumberFormat(isPersian?"fa-IR":"en",{useGrouping:false}).format(Number(latest.first_origin.slice(0,4)));
  const answer = [isPersian
    ? `**حوالهٔ درهم قوی‌ترین نامزدِ کوتاه‌مدت این آزمون بود.** در ${f(latest.n)} نمونهٔ سال ${year}، اضافه‌کردن تغییر روزانهٔ حوالهٔ درهم، خطای میانگینِ برآورد روز بعد را از **${f(losses.usd_only)}** به **${f(losses.with_driver)} تومان** رساند. تغییر هفت‌روزهٔ درهم به‌تنهایی کمک کمتری کرد. در دورهٔ قدیمی‌تر از فرض ثابت ماندن نرخ عقب افتاد. نتیجه تاریخی است و علت حرکت دلار یا جهت حرکت بعدی را تعیین نمی‌کند.`
    : `**AED remittance movements were the strongest short-term candidate in this screen.** Across ${f(latest.n)} cases in 2026, adding the daily AED remittance move cut next-day mean absolute error from **${f(losses.usd_only)}** to **${f(losses.with_driver)} toman**. The weekly move alone helped less. It lagged the unchanged-price baseline in the older period. This historical result cannot establish the cause of a move or determine the direction of the next one.`];
  if (recent) {
    const r = data.recent;
    answer.push(r ? isPersian
      ? `از **${r.from}** تا **${r.to}**، نرخ پایانی حوالهٔ درهم **${percent(r.aed_remittance_change_pct,lang)}** و میانگین روزانهٔ دلار آزاد **${percent(r.usd_change_pct,lang)}** تغییر کردند. قیمت‌های دو منبع در ساعت‌های یکسان ثبت نشده‌اند.`
      : `From **${r.from}** to **${r.to}**, the AED remittance close changed **${percent(r.aed_remittance_change_pct,lang)}** and the USD daily mean changed **${percent(r.usd_change_pct,lang)}**. These are different observation clocks.`
      : isPersian ? "دو تاریخ مشترک تازه برای مقایسهٔ میانگین روزانهٔ دلار و حوالهٔ درهم در دسترس نبود."
      : "Two recent matching closed dates for USD and AED remittances were unavailable.");
  }
  answer.push(isPersian
    ? "تتر، طلای داخلی، شاخص جهانی دلار فدرال رزرو و برنت در افق‌های آزموده‌شده بهبود پایدار ندادند. برای توضیح حرکت فعلی باید زمان خبرهای تحریم و دسترسی به ارز حاصل از صادرات و تسویه را با تغییر قیمت مقایسه کرد."
    : "Tether, local gold, the Fed broad dollar index and Brent showed no consistent improvement across the tested horizons. Explaining a current move requires dated evidence for sanctions news and access to export proceeds and settlement.");
  return {method:"deterministic_evidence", status:recent && !data.recent?"partial":"answered", answer:answer.join("\n\n"), citations, context:null};
}
