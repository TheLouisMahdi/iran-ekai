import seed from "./food-seed.json" with { type:"json" };
import events from "../../data/phase02/iran-events.json" with {type:"json"};
import { persianPeriod } from "./persian.mjs";

// Select only documented public announcements, preserving their civil date.
const titles = {
  "ofac-exchange-designations-2026-06-02":"اعلام تحریم‌های مرتبط با صرافی‌ها از سوی اوفک",
  "reported-nightly-usdt-restrictions-2026-10-12":"گزارش محدودیت برنامه‌ریزی‌شدهٔ شبانهٔ صرافی‌ها",
  "mehr-sci-cpi-publication-2026-10-28":"انتشار ارقام تورم مهر به نقل از مرکز آمار در خبرگزاری مهر",
  "ofac-oil-shipping-alert-2026-11-04":"انتشار هشدار اوفک دربارهٔ حمل نفت ایران",
};
const announcements = events.filter(e=>Object.hasOwn(titles,e.id)).map(e=>({
  period:persianPeriod(Date.parse(e.announced_date+"T12:00:00Z")),
  date:e.announced_date, fa:titles[e.id], en:e.title, category:e.category,
  source:{name:e.supporting[0].publisher,url:e.supporting[0].url,kind:e.verification},
}));
export default { ...seed, announcements };
