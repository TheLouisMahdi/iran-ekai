import {methods,methodology} from "./economic-methods.mjs";
import {normalize} from "./persian.mjs";
import {number} from "./food.mjs";
import {moneyMentions} from "./historical-value.mjs";

const money=n=>Number.isFinite(n) && n>0 && n<=1e15;
const rate=n=>Number.isFinite(n) && n> -100 && n<=10000;
const valid=ok=>{if(!ok)throw Error("invalid_economic_inputs");};
export function compute(model,a) {
  let result;
  switch(model) {
    case "fisher":
      valid(rate(a.nominal) && rate(a.inflation));
      result={realPct:100*((1+a.nominal/100)/(1+a.inflation/100)-1)};
      break;
    case "wage": {
      valid(rate(a.inflation));
      if(a.raise!=null) {
        valid(rate(a.raise) && a.before==null && a.after==null);
        result={growthPct:100*((1+a.raise/100)/(1+a.inflation/100)-1)};
      } else {
        valid(money(a.before) && money(a.after));
        const realPay=a.after/(1+a.inflation/100);
        result={realPay,growthPct:100*(realPay/a.before-1),breakEven:a.before*(1+a.inflation/100)};
      }
      break;
    }
    case "annuity": {
      const {principal,months,interest,basis}=a;
      valid(money(principal) && Number.isInteger(months) && months>0 && months<=600 &&
        rate(interest) && interest>=0 && ["monthly","nominalAnnual","effectiveAnnual"].includes(basis));
      const j=basis==="monthly"?interest/100:basis==="nominalAnnual"?interest/1200:Math.expm1(Math.log1p(interest/100)/12);
      const payment=j===0?principal/months:principal*j/-Math.expm1(-months*Math.log1p(j));
      const total=payment*months;
      result={payment,total,interestPaid:j===0?0:total-principal};
      break;
    }
    case "dti":
      valid(money(a.income) && (money(a.debt)||a.debt===0));
      result={debtPct:100*a.debt/a.income};
      break;
    case "npv":
      valid(money(a.cost) && Array.isArray(a.flows) && a.flows.length>0 && a.flows.length<=60 &&
        a.flows.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e15) && rate(a.discount));
      result={netValue:a.flows.reduce((sum,v,i)=>sum+v/(1+a.discount/100)**(i+1),-a.cost)};
      break;
    default:throw Error("unknown_economic_model");
  }
  valid(Object.values(result).every(x=>Number.isFinite(x) && Math.abs(x)<=1e17));
  return result;
}

export function identify(question) {
  const q=normalize(question.toLowerCase());
  if (/ارزش (?:فعلی|حال) خالص|خالص ارزش (?:فعلی|حال)|\bnpv\b|net present value/.test(q)) return "npv";
  if (/نسبت (?:اقساط|قسط|بدهی) به (درآمد|حقوق)|\bdti\b|debt.to.income/.test(q) ||
    (/قسط|اقساط|پرداخت بدهی|debt payments?/.test(q) && /درآمد ناخالص|حقوق ناخالص|gross (?:monthly )?(?:income|salary)/.test(q))) return "dti";
  if (/حقوق واقعی|دستمزد (?:حقیقی|واقعی)|real (?:wages?|salary|income)|رشد واقعی حقوق/.test(q) ||
    (/حقوق|دستمزد|salary|wages?/.test(q) && /تورم|inflation/.test(q) && /درصد|[%٪]/.test(q))) return "wage";
  if (/فیشر|fisher|real (?:interest|return|rate)|(?:بهره|سود|بازده|نرخ سود|نرخ بهره) (?:واقعی|حقیقی)/.test(q) ||
    (/سود|بازده|بهره|nominal return|interest/.test(q) && /تورم|inflation/.test(q) && !/قسط|اقساط|payment|instal+ment/.test(q))) return "fisher";
  if (/اقساط مساوی|وام با مانده نزولی|ordinary annuity|amortiz|amortis/.test(q) ||
    (/قسط|اقساط|loan payment|instal+ment/.test(q) && /سود|بهره|نرخ وام|interest|annual rate/.test(q) &&
     !/تورم|ارزش واقعی|inflation|real value/.test(q) && moneyMentions(q).length<=1)) return "annuity";
  if (/روش لو(?: |$)|شاخص لو(?: |$)|lowe index|fixed basket method/.test(q)) return "basket";
  if (/اعتبارسنجی پیش بینی|خطای پیش بینی|forecast (?:accuracy|validation)|rolling origin/.test(q)) return "evaluation";
  if (/فرمول قدرت خرید|روش محاسبه قدرت خرید|how to deflate|چرا.*ارزش.*قسط/.test(q) && !moneyMentions(q).length) return "power";
  return null;
}

function percentInputs(q) {
  return [...q.matchAll(/(?<![\d.,٬])([+-]?\d+(?:\.\d+)?)\s*(?:%|٪|درصد|percent\b)/g)].map(m=>({value:+m[1],start:m.index,end:m.index+m[0].length}));
}
// Locate labels on either side. Reject ambiguous pairs instead of silently
// assigning inflation to interest, or income to a payment.
function pair(q,values,a,b) {
  if(values.length!==2) return null;
  const [x,y]=values;
  const left=q.slice(0,x.start), middle=q.slice(x.end,y.start), right=q.slice(y.end);
  if (a.test(middle)===b.test(middle)) return null;
  const forward=[x.value,y.value], backward=[y.value,x.value];
  if (a.test(left) && b.test(middle)) return forward;
  if (b.test(left) && a.test(middle)) return backward;
  if (a.test(middle) && b.test(right)) return forward;
  if (b.test(middle) && a.test(right)) return backward;
  return null;
}
export function readInputs(model,question) {
  const q=normalize(question.toLowerCase()).replaceAll("−","-")
    .replace(/(میلیون|میلیارد) و (?=[+-]?\d+ (?:میلیون|میلیارد))/gu,"$1، ");
  if (/منفی|negative|درصد کاهش|% (?:drop|decrease)/.test(q))return null;
  const rates=percentInputs(q), amounts=moneyMentions(q);
  const single=rates[0]?.value;
  if (model==="fisher" && /ماهانه|monthly/.test(q) && /سالانه|annual|yearly/.test(q)) return null;
  if (model==="fisher" || model==="wage") {
    if(!/تورم|inflation/.test(q))return null;
    if(model==="wage" && rates.length===1 && amounts.length===2 && !/کاهش تورم/.test(q)) {
      const order=pair(q,amounts,/قبلی|قدیم|پیشین|old|before/,/جدید|فعلی|new|now/);
      if(!order && !/از .* به |from .* to /.test(q))return null;
      const [before,after]=order??amounts.map(a=>a.value);
      return {before,after,inflation:single};
    }
    const vals=pair(q,rates,model==="fisher"?/سود|بهره|بازده|interest|return|nominal/:/حقوق|دستمزد|wage|salary|raise/,/تورم|inflation/);
    if(!vals || /کاهش (?:حقوق|دستمزد)|pay cut|wage cut/.test(q)) return null;
    return {[model==="fisher"?"nominal":"raise"]:vals[0],inflation:vals[1]};
  }
  if(model==="dti") {
    if(!/ناخالص|gross/.test(q) || !/ماهانه|ماهی|monthly|per month/.test(q) || /سالانه|annual|yearly/.test(q))return null;
    const vals=pair(q,amounts,/اقساط|قسط|بدهی|debt|payments?|instal+ment/,/حقوق|درآمد|income|salary/);
    return vals?{debt:vals[0],income:vals[1]}:null;
  }
  if(model==="annuity") {
    const term=q.match(/(?<![\d.])(\d+)\s*[- ]?(?:ماه(?:ه)?(?![\p{L}])|months?\b)/u);
    if(!term || amounts.length!==1 || rates.length!==1 || /کارمزد|تنفس|fees?|grace/.test(q))return null;
    const basis=/سالانه|annual|yearly/.test(q)?
      (/مؤثر|موثر|effective/.test(q)?"effectiveAnnual":"nominalAnnual"):
      /(?:نرخ|سود|بهره) ماهانه|ماهانه (?:سود|بهره)|monthly (?:interest|rate)|(?:%|درصد|٪) (?:در ماه|ماهانه|monthly)/.test(q)?"monthly":null;
    return basis?{principal:amounts[0].value,interest:single,basis,months:+term[1]}:null;
  }
  if(model==="npv" && rates.length===1 && amounts.length>=2 && /تنزیل|discount/.test(q) &&
     /هزینه اولیه|سرمایه گذاری اولیه|initial (?:cost|investment|outlay)/.test(q) &&
     /جریان|cash ?flows?/.test(q) && !/هر (?:سال|ماه)|every|each|پرداخت|خروجی|outflow/.test(q)) {
    if(!/هزینه اولیه|سرمایه گذاری اولیه|initial (?:cost|investment|outlay)/.test(q.slice(0,amounts[0].start)) ||
       (/ماهانه|monthly/.test(q) && /سالانه|annual|yearly/.test(q)))return null;
    return {cost:amounts[0].value,flows:amounts.slice(1).map(x=>/[-−]\s*$/.test(q.slice(0,x.start))?-x.value:x.value),discount:single};
  }
  return null;
}

export function modelResult(model,question) {
  const result=methodology(model);
  const input=readInputs(model,question);
  const numeric=/\d/.test(normalize(question)) || moneyMentions(normalize(question)).length>0;
  if(input) {
    try {
      const values=compute(model,input);
      return {...result,data:{...result.data,status:"computed",input,values}};
    } catch { /* return requirements below */ }
  }
  return {...result,data:{...result.data,status:numeric && !["evaluation","power","basket"].includes(model)?"needs_input":"definition"}};
}

export function renderModel({data,evidence},lang) {
  const {model,status,input:a,values:v}=data;
  const m=methods[model], t=(fa,en)=>lang==="fa"?fa:en;
  const money=x=>number(x,lang)+t(" تومان"," tomans");
  const pct=x=>number(x,lang,2)+t("٪","%");
  const lines=[];
  if(v) {
    if(model==="fisher") lines.push(
      t("نرخ واقعی بر اساس فرض‌های شما","Real rate under your assumptions")+" **"+pct(v.realPct)+"**",
      t("بازده اسمی مؤثر ","Effective nominal return ")+pct(a.nominal)+t(" و تورم همان دوره "," and same-period inflation ")+pct(a.inflation));
    if(model==="wage") {
      lines.push(t("رشد واقعی حقوق ","Real wage growth ")+"**"+pct(v.growthPct)+"**",
        (a.raise!=null?t("رشد اسمی ","Nominal increase ")+pct(a.raise):
          t("حقوق از ","Pay from ")+money(a.before)+t(" به "," to ")+money(a.after))+t(" با تورم "," with inflation ")+pct(a.inflation));
      if(v.realPay!=null) lines.push(t("حقوق جدید به قیمت ابتدای دوره ","New pay at initial prices ")+money(v.realPay),
        t("حقوق لازم برای حفظ قدرت خرید ","Pay required to maintain purchasing power ")+money(v.breakEven));
    }
    if(model==="annuity") {
      const label={monthly:t("ماهانه","monthly"),nominalAnnual:t("اسمی سالانه تقسیم بر ۱۲","nominal annual divided by 12"),
        effectiveAnnual:t("مؤثر سالانه با تبدیل مرکب به ماهانه","effective annual compounded to monthly")};
      lines.push(t("قسط ماهانه حدود ","Monthly payment about ")+"**"+money(v.payment)+"**",
        money(a.principal)+" · "+number(a.months,lang)+t(" ماه · نرخ "," months · rate ")+pct(a.interest)+" "+label[a.basis],
        t("مجموع پرداخت ","Total paid ")+money(v.total)+t(" و مجموع سود "," and total interest ")+money(v.interestPaid));
    }
    if(model==="dti") lines.push(t("سهم پرداخت‌های ذکرشده از درآمد ناخالص ","Reported payments as a share of gross income ")+"**"+pct(v.debtPct)+"**",
      money(a.debt)+t(" از "," out of ")+money(a.income));
    if(model==="npv") lines.push(t("ارزش فعلی خالص ","Net present value ")+"**"+money(v.netValue)+"**",
      t("هزینهٔ اولیه ","Up-front cost ")+money(a.cost)+t(" و نرخ تنزیل هر دوره "," and per-period discount rate ")+pct(a.discount),
      t("جریان‌های پایان دوره به ترتیب (تومان) ","Ordered end-of-period flows in tomans ")+a.flows.map(x=>number(x,lang)).join(t("، ",", ")));
  }
  if(status==="needs_input") lines.push(t(m.inputsFa,m.inputsEn));
  lines.push(m[lang],"`"+m.formula+"`");
  return {economic_model:model,calculation_verified:!!v,method:"tool_receipt",context:null,
    status:status==="needs_input"?"needs_input":"answered",answer:lines.join("\n\n"),citations:evidence};
}
