import { foods, packaged } from "./food-catalog.mjs";
import { announcements, foodSources, compare, monthName, number, percent, previousMonth, unit } from "./food.mjs";
import seed from "./food-release.mjs";
import { months, normalize } from "./persian.mjs";
import {methods} from "./economic-methods.mjs";

const names = new RegExp("(?<![\\p{L}])(" + months.join("|") + ")(?![\\p{L}])(?: +(1[34]\\d{2}))?|\\b(1[34]\\d{2})[-/](0?[1-9]|1[0-2])\\b","gu");
function requestedPeriods(q, observations) {
  const latestPeriod=observations.at(-1).period;
  const years = [...q.matchAll(/\b(1[34]\d{2}|20\d{2})\b/g)].map(m=>m[0]);
  const periods = [...q.matchAll(names)].map(([,month,year,y,m])=>
    (year ?? y ?? years.at(-1) ?? latestPeriod.slice(0,4))+"-"+String(m ?? months.indexOf(month)+1).padStart(2,"0"));
  if ((years.length && !periods.length) || periods.length>2 || periods.some(p=>!observations.some(r=>r.period===p))) return null;
  if (!periods.length && /دلار|ارز|usd|dollar/u.test(q) && /ثابت|کمترین تغییر|flat|stable/u.test(q)) {
    const closest = observations.map(row=>compare(row.period,undefined,observations)).filter(row=>row.gap!=null)
      .sort((a,b)=>Math.abs(a.usd)-Math.abs(b.usd))[0];
    if (closest) return {to:closest.to,from:closest.from,closest:true};
  }
  const to = periods.at(-1) ?? latestPeriod;
  return {to,from:periods.length===2 ? periods[0] : previousMonth(to)};
}

function matches(q, items) {
  return Object.keys(items).filter(id=>{
    const pattern = items[id].match.source;
    return new RegExp("(?<![\\p{L}])(?:"+pattern+")(?![\\p{L}])","u").test(q);
  });
}

export function foodAnswer(question,lang,release=seed) {
  const {observations}=release;
  const latestPeriod=observations.at(-1).period;
  const citations=foodSources(release);
  const q = normalize(question.toLowerCase()).replace(/گوشت مرغ/g,"مرغ");
  const annual = matches(q, packaged);
  const ids = matches(q.replace(/تخم ?مرغ/g,"eggs").replace(/روغن مایع|liquid (?:cooking )?oil/g,""),foods);
  const general = /خوراکی|خورد و خوراک|خوردوخوراک|مواد غذایی|سبد غذا|سبد معیشت|هزینه غذا|تورم غذا|food (?:basket|prices?|inflation|costs?)|grocer(?:y|ies)|packaged foods?/u.test(q);
  const industrial = /بسته بندی|شرکتی|packaged/u.test(q);
  if (!(ids.length || annual.length || general || (industrial && /اقلام|مواد غذایی|محصولات غذایی/u.test(q)))) return null;
  if (!general && !annual.length && ids.every(id=>["milk","sugar","yogurt"].includes(id)) &&
      !/قیمت|تغییر|چند|خوراک|گر[او]ن|تورم|هزینه|price|cost|inflation|how much/u.test(q)) return null;

  const t = (a,b)=>lang==="fa"?a:b;
  const reply = (status,answer,sources=[citations[0]])=>({
    status,answer,method:"economic_calculation",context:null,citations:sources,
  });
  const money = n=>number(n,lang)+t(" تومان"," tomans");
  const pct = n=>percent(n,lang);
  const month = p=>monthName(p,lang);
  const range = requestedPeriods(q,observations);
  const report = range && compare(range.to,range.from,observations);
  const span = month(observations[0].period)+t(" تا "," to ")+month(latestPeriod);
  if (!report || /فردا|پیش بینی|آینده|هفته بعد|ماه بعد|سال بعد|دیروز|forecast|tomorrow|yesterday|next (?:month|week|year)/u.test(q) ||
      (!annual.length && !industrial && /پارسال|سال قبل|سال گذشته|سالانه|نقطه به نقطه|last year|annual|year.on.year/u.test(q))) {
    return reply("unavailable",t("فقط میانگین‌های ماهانهٔ "+span+" را دارم. می‌توانی دو ماه این بازه را مقایسه کنی.",
      "I have monthly observations for "+span+". Try two months in that range."));
  }
  const {from,to,before,cost,growth,usd,gap,prices,contributions,purchasingPower,yoy} = report;
  const lines = [t("آرشیو ماهانهٔ مناطق شهری ایران، "+month(to)+" · فکت‌نامه به نقل از مرکز آمار.",
    "Monthly urban Iran archive for "+month(to)+" · SCI data via Factnameh.")];
  const sources = [citations[0]];
  let status = "answered";
  if (range.closest) lines.push(t("از میان ماه‌های دارای دادهٔ کامل سبد، این ماه کمترین تغییر مطلق دلار را نسبت به ماه قبل داشت.",
    "This month had the smallest absolute USD change among adjacent months with complete basket data."));
  if (/امروز|الان|لحظه|این هفته|این ماه|today|live|right now|this month/u.test(q)) {
    status="partial";
    lines.push(t("قیمت روز فروشگاه در دسترس نیست.","Live retail prices are unavailable."));
  }
  if ((ids.includes("milk") && /لیتر|lit(?:er|re)/u.test(q)) ||
      (ids.includes("rice") && /ایرانی|خارجی|imported|domestic/u.test(q)) ||
      (ids.includes("meat") && /گوساله|گوسفند|beef|lamb/u.test(q))) {
    status="partial";
    lines.push(t("برای نوع یا واحد دقیق درخواستی قیمت جدا ندارم. اعداد زیر فقط برای واحد و گروه درج‌شده‌اند.",
      "The exact requested variant or unit is unavailable. The figures refer only to the labeled units and groups."));
  }
  const showRates = industrial && !ids.length && !annual.length ? Object.keys(packaged) : annual;
  const showBasket = !ids.length && !showRates.length || /سبد|basket/u.test(q);
  if (ids.length || showBasket) sources.push(citations[1]);
  if (showBasket) {
    lines.push(t("سبد آزمایشی هفت‌قلمی با مقادیر ثابت، جدا از تورم رسمی کشور.",
      "Experimental seven-item fixed basket, separate from national CPI."));
    if (growth != null) {
      lines.push(t("هزینه از "+money(before)+" در "+month(from)+" به **"+money(cost)+"** در "+month(to)+" رسید ("+pct(growth)+"). با بودجهٔ ثابت، مقدار قابل خرید "+pct(purchasingPower)+" تغییر کرد.",
        "Cost went from "+money(before)+" in "+month(from)+" to **"+money(cost)+"** in "+month(to)+" ("+pct(growth)+"). The quantity affordable on a fixed budget changed by "+pct(purchasingPower)+"."));
      const lead = contributions[0];
      if (lead.toman>0) lines.push(t("بیشترین سهم در افزایش هزینه را "+foods[lead.id].fa+" با "+money(lead.toman)+" داشت.",
        foods[lead.id].en+" made the largest upward contribution, "+money(lead.toman)+"."));
    } else {
      status="partial";
      if (cost != null) lines.push(t("هزینهٔ سبد ","Basket cost ")+money(cost));
      lines.push(t("برای مقایسهٔ سبد، قیمت معتبر همهٔ اقلام هر دو ماه لازم است.","Both months need a complete set of consistent basket prices."));
    }
  }
  for (const id of ids) {
    const p=prices[id];
    const label = foods[id][lang]+" · "+unit(id,lang)+" · ";
    if (p.now == null) {
      status="partial";
      lines.push(label+t("قیمت قابل تأیید نیست.","No consistent price available."));
    } else {
      lines.push(label+money(p.now)+(p.change == null ? "" : t("، تغییر نسبت به "," · change since ")+month(from)+" "+pct(p.change)));
      if (p.change == null && /تغییر|مقایسه|change|compare/u.test(q)) status="partial";
    }
  }
  if (showRates.length) {
    sources.push(citations[2]);
    lines.push(t("تغییر نسبت به ماه مشابه سال پیش، بدون قیمت برند خاص","Change from the same month last year across brands"));
    for (const id of showRates) {
      lines.push("- "+packaged[id][lang]+" · "+pct(yoy[id]));
      if (yoy[id] == null) status="partial";
    }
    if (/قیمت|چند تومان|price|how much/u.test(q)) status="partial";
  }
  if (showBasket || /دلار|ارز|\busd\b|dollar/u.test(q)) {
    if (usd == null) {
      status="partial";
      lines.push(t("دادهٔ کامل دلار برای هر دو ماه ندارم.","USD coverage is incomplete."));
    } else {
      sources.push(citations[3]);
      lines.push(t("تغییر میانگین دلار آزاد از "+month(from)+" تا "+month(to)+" برابر "+pct(usd)+" بود.",
        "Mean indicative USD changed by "+pct(usd)+" from "+month(from)+" to "+month(to)+"."));
      if (showBasket && gap != null) lines.push(t("اختلاف رشد سبد با دلار "+number(gap,lang,2)+" واحد درصد است.",
        "Basket growth minus USD growth was "+number(gap,lang,2)+" percentage points."));
    }
  }
  if (/علت|چرا|تحریم|رویداد|اتفاق|why|cause|sanction|event/u.test(q)) {
    const events = announcements.filter(e=>e.period === to &&
      (!/تحریم|sanction/u.test(q) || e.category === "sanction"));
    status = "partial";
    lines.push(events.length ? t("اعلام‌های ثبت‌شده در ماه گزارش (تاریخ میلادی اعلام، مستقل از زمان اجرا)",
      "Archived announcements in the reporting month (Gregorian announcement dates, separate from effective dates)") :
      t("در آرشیو محدود این ماه، اعلام مرتبطی ثبت نشده است.","No matching announcement in this month's limited archive."));
    for (const event of events) {
      lines.push("- "+event.date+" · "+event[lang]);
      sources.push(event.source);
    }
  }
  if (/دلار|ارز|علت|چرا|تحریم|رویداد|اتفاق|usd|dollar|why|cause|sanction|event/u.test(q)) {
    lines.push(t("هم‌زمانی تغییرات، اثر علّی ارز یا یک رویداد را ثابت نمی‌کند.",
      "Co-movement cannot establish the effect of FX or an event."));
  }
  if(showBasket)sources.push(methods.basket.reference);
  return reply(status,lines.join("\n\n"),sources);
}
