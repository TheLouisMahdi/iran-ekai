import { normalize } from "./persian.mjs";
import { calculateFinance, formatFinanceCalculation } from "./finance-calculations.mjs";
import { financeEvidence } from "./finance-knowledge.mjs";

const operations = [
  { id:"gross_margin", intent:/حاشیه سود ناخالص|سود ناخالص|gross (?:profit|margin)/u,
    labels:{ sales:"فروش(?: خالص)?|net sales", cogs:"بهای (?:تمام شده|کالای فروش رفته)|هزینه کالای فروش رفته|cogs|cost of goods sold" } },
  { id:"current_ratio", intent:/نسبت جاری|current ratio/u,
    labels:{ assets:"دارایی(?: های)? جاری|current assets", liabilities:"بدهی(?: های)? جاری|current liabilities" } },
  { id:"break_even", intent:/سر به سر|سربه سر|break[ -]even/u,
    labels:{ fixed:"هزینه ثابت|هزینه های ثابت|fixed costs?", price:"قیمت فروش(?: هر واحد)?|unit price", variable:"هزینه متغیر(?: هر واحد)?|variable cost per unit" } },
  { id:"straight_line", intent:/استهلاک (?:خط مستقیم|سالانه)|straight[ -]line depreciation/u,
    labels:{ cost:"بهای (?:خرید|دارایی)|قیمت خرید|asset cost", residual:"ارزش (?:اسقاط|باقیمانده|باقی مانده)|residual value|salvage value", life:"عمر مفید|useful life" } },
];

const amount = /(-?\d+(?:[,٬]\d{3})*(?:\.\d+)?)\s*(هزار|میلیون|میلیارد|thousand|million|billion)?/u;
const scale = { هزار:1e3, میلیون:1e6, میلیارد:1e9, thousand:1e3, million:1e6, billion:1e9 };
const currencyPatterns = {
  IRT:/تومان|تومن|\btomans?\b/u, IRR:/ریال|\brials?\b/u, USD:/دلار|\busd\b|\$/u, EUR:/یورو|\beur\b|€/u,
};

export function preciseFinanceAnswer(question, lang) {
  const text = normalize(question.toLowerCase()).replace(/[\u064b-\u065f]/gu, "");
  const matches = operations.filter(item => item.intent.test(text));
  if (matches.length !== 1 || /سود خالص|مالیات|ارزش افزوده|نرخ ارز|net profit|net income|tax|exchange rate/u.test(text)) return null;
  const [method] = matches;
  const currencies = Object.entries(currencyPatterns).filter(([,pattern]) => pattern.test(text)).map(([currency])=>currency);
  if (currencies.length !== 1) return null;
  const entries = Object.entries(method.labels).map(([key, label]) => {
    const matches = [...text.matchAll(new RegExp("(?:" + label + ")" +
      /\s*(?:=|:|برابر(?: با)?|is|of)?\s*/u.source + amount.source, "gu"))];
    if (matches.length !== 1) return [key, NaN];
    const [, number, unit] = matches[0];
    return [key, Number(number.replace(/[,٬]/g, "")) * (scale[unit] ?? 1)];
  });
  if (entries.some(([,value])=>!Number.isFinite(value))) return null;
  if (method.id === "straight_line" && !/(عمر مفید|useful life)\s*(?:=|:|is|of)?\s*\d+\s*(سال|years?)/u.test(text)) return null;
  try {
    const result = calculateFinance({ operation:method.id, inputs:Object.fromEntries(entries), currency:currencies[0] });
    return { method:"economic_calculation", status:"answered", context:null, answer:formatFinanceCalculation(result,lang),
      citations:financeEvidence([result.topic]) };
  } catch {
    return null;
  }
}
