import { normalize, months as names, persianPeriod } from "./persian.mjs";
import { moneyMentions } from "./historical-value.mjs";
import { foodSources, monthName, number, percent } from "./food.mjs";
import { foods } from "./food-catalog.mjs";
import { nationalHistory, offsetMonth } from "./power-index.mjs";
import { power, rangeOf } from "./power.mjs";
import { classify } from "./power-intent.mjs";
import model from "./power-model.json" with {type:"json"};
import {methods} from "./economic-methods.mjs";

const dates=new RegExp("(?<![\\p{L}])("+names.join("|")+")(?: ماه)?(?![\\p{L}])(?: +(1[34]\\d{2}))?|\\b(1[34]\\d{2})[-/](\\d{1,2})(?:[-/](\\d{1,2}))?\\b","gu");
const loan=/قسط|اقساط|بازپرداخت|وام|instal+ments?|loans?|monthly payment|repayments?/;
const paymentMarker=/قسط|اقساط|ماهی|ماهانه|هر ماه|instal+ments?|monthly|repayments?/;
const loss=/افت ارزش|کاهش ارزش|قدرت خرید|ارزش (?:پول|واقعی|حقیقی)|ارزشش|می ?ارز|بی ارزش|آب رفت|purchasing power|real value|worth|adjusted/;
export function powerIntent(question) {
  const text=normalize(question.toLowerCase()).replace(/(?<!\p{L})یه (?=میلیون|میلیارد|هزار|تومن|تومان)/gu,"یک ")
    .replace(/(میلیون|میلیارد) و (?=(?:\d+(?:\.\d+)?|یک|دو|سه|چهار|پنج) (?:میلیون|میلیارد))/gu,"$1، ");
  const amounts=moneyMentions(text);
  const prediction=classify(text,model);
  const debt=loan.test(text);
  if (!debt && /ارزش دلاری|چند دلار|in dollars|worth in usd|به دلار/.test(text)) return null;
  const learned=prediction.label!=="other" && prediction.margin>0.24;
  if (!amounts.length && !(debt && loss.test(text))) return null;
  if (!debt && !(loss.test(text) || learned || /ضرر کردم|ارزش.*کم شد|ارزش.*افت|worth today/.test(text) ||
      (/تورم|inflation/.test(text) && /پول|نقد|cash|salary|درصد|%|٪/.test(text)))) return null;
  if (debt && !paymentMarker.test(text) && !loss.test(text) && !/تورم|inflation/.test(text)) return null;
  if (debt && !/تورم|ارزش|گرانی|گرونی|inflation|real|worth/.test(text) && amounts.length<2 && !learned) return null;
  if (debt && amounts.length===1 && /(?:محاسبه|مبلغ|چند|how much).{0,10}(?:قسط|installment)|(?:قسط|installment).*(?:چقدر میشه|چنده)/.test(text) && !loss.test(text)) return null;
  const input={text,debt,amounts};
  if ((!debt && amounts.length!==1) || amounts.length>2 || !amounts.length) return {...input,error:"amount"};
  if (debt && amounts.length===1 && !paymentMarker.test(text)) return {...input,error:"payment"};
  if (debt && amounts.length===1 && /وام|loan/.test(text) &&
      !paymentMarker.test(text.slice(0,amounts[0].start)) &&
      !/^\s*(?:قسط|ماهی|monthly|instal+ment)/.test(text.slice(amounts[0].end))) return {...input,error:"payment"};
  const reverse=debt && amounts.length===2 && paymentMarker.test(text.slice(0,amounts[0].start))
    && /وام|loan/.test(text.slice(amounts[0].end));
  const amount=amounts[reverse?1:0].value;
  const payment=debt?amounts[reverse?0:amounts.length-1].value:undefined;
  const term=text.match(/(?:^|\s)(\d{1,3})\s*(?:ماه(?:ه)?(?![\p{L}]|\s*(?:پیش|قبل))|قسط|months?\b|payments?\b)/u);
  const duration=term?Number(term[1]):/ماه دوم|second month/.test(text)?2:null;
  const rate=text.match(/(?:تورم|inflation)\s*(?:(سالانه|ماهیانه|ماهانه|ماهی|annual|monthly|سالانه موثر)\s*)?([+-]?\d+(?:\.\d+)?)\s*(?:درصد|٪|%)(?:\s*(ماهانه|سالانه|monthly|annual|در ماه|در سال))?/) ??
    text.match(/(annual|monthly)\s+([+-]?\d+(?:\.\d+)?)%\s+inflation/) ??
    text.match(/(ماهانه|سالانه)\s*([+-]?\d+(?:\.\d+)?)\s*(?:درصد|٪|%)\s*تورم/);
  const frequency=rate?.[1]??rate?.[3];
  if (rate && !frequency) return {...input,error:"rate"};
  if (!rate && /تورم|inflation/.test(text) && /%|٪|درصد/.test(text) && !/بهره|سود|interest/.test(text)) return {...input,error:"rate"};
  return {...input,amount,payment,duration,rate:rate?Number(rate[2]):undefined,
    frequency:/ماه|monthly/.test(frequency)?"monthly":"annual"};
}
function resolve(input,history) {
  const {text,rate,duration,amount,payment,frequency}=input;
  const latest=Object.keys(history).sort().at(-1);
  const all=[...text.matchAll(dates)];
  const years=[...text.matchAll(/\b(1[34]\d{2}|20\d{2})\b/g)].map(m=>m[1]);
  const year=years.at(-1)??latest.slice(0,4);
  const periods=all.map(([,name,y,yy,m])=>(yy??y??year)+"-"+String(m??names.indexOf(name)+1).padStart(2,"0"));
  if (periods.length>2 || years.some(y=>y.startsWith("20")) || (years.length && !periods.length) ||
      all.some(m=>m[5] && (+m[5]<1 || +m[5]>31))) throw Error("period");
  const args={amount,payment,rate,frequency,basis:/سبد خوراکی|food basket/.test(text)?"basket":"national"};
  if (rate!=null) {
    if (!duration || periods.length) throw Error("duration");
    return {...args,months:duration};
  }
  if (/آینده|بعدی|پیش بینی|future|forecast|next year/.test(text)) throw Error("scenario");
  const ago=text.match(/(\d+)\s*(?:ماه (?:قبل|پیش)|months? ago)/);
  const past=ago?Number(ago[1]):/پارسال|سال قبل|سال پیش|last year/.test(text)?12:/ماه قبل|ماه پیش|last month/.test(text)?1:null;
  const example=!periods.length && !past;
  if (example && !payment) throw Error("period");
  if (example && duration>2) throw Error("scenario");
  const from=periods[0]??offsetMonth(example?latest:persianPeriod(Date.now()),-(past??duration??2));
  const to=periods[1]??(duration?offsetMonth(from,duration):latest);
  if (duration && periods.length===2 && offsetMonth(from,duration)!==to) throw Error("duration");
  return {...args,from,to,example};
}

export async function powerAnswer(question,lang,sources) {
  const input=powerIntent(question);
  if (!input) return null;
  const fa=lang==="fa",t=(a,b)=>fa?a:b;
  const money=n=>number(n,lang)+t(" تومان"," tomans");
  const month=p=>monthName(p,lang);
  const base={context:null,method:"economic_calculation",citations:[]};
  const calculator={name:t("جدول کامل محاسبه","Full calculator"),url:"https://thelouismahdi.github.io/iran-ekai/"+(fa?"":"en-")+"power.html"};
  const prompts={
    amount:t("مبلغ را با واحد بنویسید، مثلاً «۵۰ میلیون تومان از مهر ۱۴۰۴ تا مهر ۱۴۰۵ چقدر قدرت خرید از دست داد؟»","Give one amount with units and two Solar Hijri months."),
    payment:t("مبلغ ثابت هر قسط را هم بنویسید. اصل وام به تنهایی کافی نیست.","Provide the fixed payment as well as the principal."),
    period:t("ماه و سال شمسی مبنا و پایان را مشخص کنید، مثلاً از ۱۴۰۴/۰۷ تا ۱۴۰۵/۰۷.","Specify start and end Solar Hijri months, e.g. 1404/07 to 1405/07."),
    rate:t("نرخ تورم و دوره‌اش را صریح بنویسید، مثلاً «تورم سالانه ۴۰ درصد». نرخ سود وام جداست.","Specify monthly or annual inflation explicitly. The loan interest rate is separate."),
    scenario:t("برای آینده، تعداد ماه‌ها و فرض تورم را بدهید، مثلاً «۱۲ ماه با تورم سالانه ۴۰ درصد».","For a future scenario give months and an assumed inflation rate, e.g. 12 months with annual 40% inflation."),
    duration:t("برای سناریو تعداد ماه و نرخ تورم کافی است. برای تاریخچه دو ماه شمسی سازگار بدهید.","Use a term in months with an assumed rate, or a consistent pair of historical months."),
    months:t("پایان باید پس از شروع و فاصله بین ۱ تا ۳۶۰ ماه باشد.","End must follow start by 1 to 360 months."),
    coverage:t("برای این بازه شاخص کافی ندارم. ماه دیگری را جایگزین نکردم.","Missing index levels for this interval. No dates substituted."),
  };
  let result,args;
  try {
    if (input.error) throw Error(input.error);
    const state=input.rate==null?await Promise.resolve().then(()=>sources.official?.()).catch(()=>null):null;
    const history=nationalHistory(state);
    args=resolve(input,history);
    result=power(args,history,sources.food?.observations);
  } catch (err) {
    return {...base,status:"needs_input",answer:prompts[err.message]??prompts.period,citations:[calculator]};
  }
  const {amount,payment,rows,cash,schedule,lossRange:r,secondary,simulated}=result;
  const lines=[];
  if (args.example) lines.push(t("تاریخ ندادی. این فقط یک مثال از آخرین ماه‌های ثبت‌شده است. برای وام خودت ماه دریافت را بگو.",
    "No date supplied. This is a historical example only. Specify the origination month for your loan."));
  lines.push(simulated?t("سناریوی فرضی با تورم "+(input.frequency==="monthly"?"ماهانه ":"سالانه مؤثر ")+percent(input.rate,lang)+" برای "+number(result.count,lang)+" ماه، بدون پیش‌بینی.",
    "Hypothetical "+input.frequency+" inflation of "+percent(input.rate,lang)+" for "+result.count+" months."):
    month(args.from)+" ← "+month(args.to)+" · "+(args.basis==="basket"?t("سبد ثابت خوراکی","Fixed food basket"):
      secondary?t("شاخص ملی با بازنشرهای ثانویه","National CPI including secondary reports"):t("شاخص ملی","National CPI"))+
      t(" · دقت ماهانه"," · monthly resolution"));
  if (!payment || input.amounts.length===2) {
    lines.push(t("قدرت خرید "+money(amount)+" در پایان، به قیمت ماه شروع **"+money(cash.real)+"** است. "+
      (cash.loss>=0?"افت ":"افزایش ")+money(Math.abs(cash.loss))+" ("+number(Math.abs(cash.lossPct),lang,2)+"٪). برای حفظ قدرت خرید اولیه "+money(cash.replacement)+" لازم است.",
      money(amount)+" at the end buys **"+money(cash.real)+"** in base-month money. Loss (negative means gain) "+money(cash.loss)+" ("+number(cash.lossPct,lang,2)+"%). Keeping purchasing power requires "+money(cash.replacement)+"."));
  }
  if (!payment && rows.length>1) {
    const time=rangeOf(rows,"real");
    lines.push(t("ارزش واقعی در "+number(time.count,lang)+" ماه پس از شروع، کمترین "+money(time.min.real)+"، میانگین "+money(time.mean)+" و بیشترین "+money(time.max.real)+" است.",
      "Monthly real values excluding the base month. Minimum "+money(time.min.real)+", mean "+money(time.mean)+", maximum "+money(time.max.real)+"."));
  }
  if (payment) {
    lines.push(t("قسط ثابت "+money(payment)+" با بهرهٔ قراردادی، از یک ماه بعد از دریافت. ارزش هر قسط به قیمت ماه شروع",
      "Fixed payment "+money(payment)+" including interest, starting one month later. Real payments at origination prices"));
    for(const row of rows.filter(row=>row.i<=12 || row.i===result.count)) {
      if(row.i>13) lines.push("…");
      lines.push("- "+(row.period?month(row.period):t("ماه ","Month ")+number(row.i,lang))+" · **"+money(row.real)+"**");
    }
    lines.push(t("بین اقساط این بازه، کمترین "+money(schedule.min.real)+"، میانگین "+money(schedule.mean)+" و بیشترین "+money(schedule.max.real)+" است.",
      "Payment minimum "+money(schedule.min.real)+", mean "+money(schedule.mean)+", maximum "+money(schedule.max.real)+"."),
      t("جمع اسمی این بازه "+money(result.nominalTotal)+" و جمع واقعی "+money(schedule.sum)+" است. از این جمع نمی‌توان ماندهٔ بدهی را تعیین کرد.",
      "This period totals "+money(result.nominalTotal)+" nominal and "+money(schedule.sum)+" real. Outstanding principal is unknown."));
  }
  if (r && !payment) lines.push(t("افت قدرت خرید بین "+number(r.count,lang)+" خوراکی قابل مقایسه، با وزن برابر و جدا از شاخص ملی (عدد منفی یعنی افزایش)",
      "Purchasing-power loss across "+r.count+" comparable foods (equal weights, negative means gain)"),
    "- "+t("کمترین ","Minimum ")+money(r.min.loss)+" · "+foods[r.min.id][lang],
    "- "+t("میانگین ","Mean ")+money(r.mean),
    "- "+t("بیشترین ","Maximum ")+money(r.max.loss)+" · "+foods[r.max.id][lang]);
  if (!r && !payment && !simulated) lines.push(t("بازهٔ کمینه و بیشینهٔ کالاها بدون قیمت‌های قابل مقایسه قابل محاسبه نیست.","No comparable food range for the selected dates."));
  const citations=[...result.sources.map(({name,url})=>({name,url}))];
  if ((r && !payment) || (!simulated && args.basis==="basket")) citations.push(foodSources(sources.food)[1]);
  citations.push(methods.power.reference);
  if(!simulated && args.basis==="basket")citations.push(methods.basket.reference);
  citations.push(calculator);
  return {...base,status:args.example||(!r&&!payment&&!simulated)?"partial":"answered",answer:lines.join("\n\n"),citations};
}
