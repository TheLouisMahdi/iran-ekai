import rules from "../../data/finance/iran-tax-1405.json" with { type:"json" };
import { normalize, persianPeriod } from "./persian.mjs";
import { financeSourceEvidence } from "./finance-knowledge.mjs";

const ruleTitles = {
  general_vat: ["نرخ عمومی ارزش افزوده", "General VAT rate"],
  business_income_exemption: ["سقف معافیت درآمد مشاغل", "Business income exemption cap"],
  immovable_property_vat: ["معافیت مالیات ارزش افزودهٔ دارایی غیرمنقول", "VAT exemption for immovable assets"],
};
export const iranTaxTopics = Object.keys(ruleTitles);

export function iranTaxReference({ topic, year, lang }, now = new Date()) {
  const fa = lang === "fa";
  if (!["fa","en"].includes(lang) || !Number.isInteger(year) || !iranTaxTopics.includes(topic)) throw Error("invalid_tax_query");
  const y = year || Number(persianPeriod(now).split("-")[0]);
  if (y !== rules.year) return { data:{ status:"unverified_year", requested_year:y, reviewed_year:rules.year }, evidence:[] };
  const rule = rules[topic];
  const digits = new Intl.NumberFormat(lang, { useGrouping:false });
  const currency = new Intl.NumberFormat(lang);
  const { sources, ...details } = rule;
  let summary;
  switch (topic) {
    case "general_vat":
      summary = fa ?
        "نرخ عمومی مالیات و عوارض ارزش افزوده در " + digits.format(y) + "، **" + digits.format(rule.rate_percent) +
        "٪** است: " + digits.format(rule.base_percent) + "٪ مادهٔ ۷ به‌علاوهٔ یک واحد درصد طبق ردیف ۱–۶–۳ جدول الزامات منابع بودجه. برای موارد معاف یا دارای حکم خاص باید نوع کالا یا خدمت بررسی شود." :
        "The general Iranian VAT and duties rate for " + y + " is **" + rule.rate_percent +
        "%**: Article 7 sets a 9% base and budget row 1–6–3 adds one percentage point. Exempt or specially rated supplies require their own classification.";
      break;
    case "business_income_exemption":
      summary = fa ? "سقف معافیت **درآمد مشمول مالیات سالانهٔ مشاغل** موضوع مادهٔ ۱۰۱ در " + digits.format(y) +
        "، **" + currency.format(rule.annual_taxable_income_cap_irt) +
        " تومان** است (ردیف ۱–۵–۲ جدول بودجه). اعمال معافیت به احراز شرایط مادهٔ ۱۰۱ و تکالیف همان مؤدی بستگی دارد." :
        "For " + y + ", budget row 1–5–2 sets the Article 101 cap on annual taxable business income at **" +
        currency.format(rule.annual_taxable_income_cap_irt) + " tomans**. Eligibility and filing obligations must be checked separately.";
      break;
    case "immovable_property_vat":
      summary = fa ?
        "دارایی غیرمنقول در جزء ۱۰ بند «الف» مادهٔ ۹ از مالیات و عوارض ارزش افزوده معاف است. برای مالیات نقل‌وانتقال، اجاره یا مالیات ارزش افزودهٔ یک خدمت جداگانه مثل حق‌العمل، حکم همان موضوع باید بررسی شود." :
        "Article 9(a)(10) exempts immovable assets from VAT. Transfer and rental taxes, and VAT on a separately supplied service such as a commission, require the applicable separate rule.";
      break;
  }
  return { data:{ status:"verified_publication", jurisdiction:"IR", year:y, topic, ...details,
    title:ruleTitles[topic][fa ? 0 : 1], summary, reviewed_on:rules.verified_on }, evidence:financeSourceEvidence(sources) };
}

export function iranTaxAnswer(question, lang, now = new Date()) {
  const text = normalize(question.toLowerCase());
  if (!/مالیات|ارزش افزوده|معافیت.*(?:مشاغل|ماده\s*101)|\b(?:vat|tax)\b/u.test(text) ||
      /آمریکا|امریکا|انگلیس|کانادا|امارات|ترکیه|آلمان|\b(?:uk|usa|canada|uae|turkey|germany)\b/u.test(text)) return null;
  const vat = /ارزش افزوده|\bvat\b/u.test(text);
  const property = /دارایی غیرمنقول|اموال غیرمنقول|خرید ملک|فروش ملک|فروش مسکن|معامله ملک|معامله مسکن|\b(?:immovable|property sale)\b/u.test(text);
  const specific = /طلا|جواهر|تنباکو|دخانیات|سیگار|کالاهای خاص|بیمه|دارو|حق کمیسیون|کمیسیون|حق العمل|سامانه|فراخوان|اظهارنامه|چطور ثبت|\b(?:gold|tobacco|commission|filing|insurance)\b/u.test(text);
  const business = /معافیت|سقف معاف/u.test(text) && /مشاغل|ماده\s*101/u.test(text);
  const general = /نرخ عمومی|نرخ استاندارد|(?:نرخ|درصد|چند|چقد)[^؟.!]{0,24}ارزش افزوده|ارزش افزوده[^؟.!]{0,20}(?:چند|چقد)|\b(?:general|standard) vat\b/u.test(text);
  const topic = vat && property && !specific ? "immovable_property_vat" :
    business && !vat && !/حقوق|اجاره/u.test(text) ? "business_income_exemption" :
      vat && general && !property && !specific ? "general_vat" : null;
  if (!topic) return null;
  const year = Number(text.match(/\b(1[34]\d{2})\b/u)?.[1] ?? 0);
  const { data,evidence } = iranTaxReference({topic,year,lang},now);
  const answer = data.summary ?? (lang === "fa" ?
    "حکم این موضوع را برای سال درخواستی احراز نکرده‌ام. حکم ثبت‌شده مربوط به ۱۴۰۵ است." :
    "The rule for the requested year is unverified. The reviewed record covers 1405 Solar Hijri.");
  return { method:"deterministic_evidence", status:data.summary?"answered":"partial", answer, context:null, citations:evidence };
}
