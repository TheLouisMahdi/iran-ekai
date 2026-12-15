import baseline from "./sector-release.mjs";
import {items,categories,sources,itemName,unitLabel,scenarioSource} from "./sector-catalog.mjs";
import {normalize} from "./persian.mjs";
import {number,percent,change} from "./food.mjs";

export const initialEconomy={feeds:baseline,checks:{}};
export const feedKey=feed=>["neighborhoods","cities"].includes(feed)?"housing":feed;
export function move(feed,id,days) {
  const value=feed?.values[id], earlier=feed?.prior?.[days]?.values[id];
  if (!value || !earlier || value.retained_at || earlier.retained_at || earlier.modelYear!==value.modelYear) return null;
  return change(earlier.price,value.price);
}
export function frameCost(materials) {
  const {cement,rebar}=materials?.values??{};
  if (!cement || !rebar || cement.retained_at || rebar.retained_at ||
      !(cement.price>0 && rebar.price>0)) return null;
  return 50*rebar.price + 0.175*cement.price;
}
export function frameExample(materials,lang,days=30) {
  const cost=frameCost(materials);
  if (!cost) return lang==="fa"?"دادهٔ سازگار برای محاسبهٔ هزینهٔ دو قلم نداریم.":"Two comparable inputs are unavailable.";
  const growth=change(frameCost(materials.prior?.[days]),cost);
  const rate=growth==null?"":lang==="fa"?
    " تغییر هزینهٔ این دو قلم در "+number(days,lang)+" روز "+percent(growth,lang)+" بوده است.":
    " The two inputs changed by "+percent(growth,lang)+" over "+days+" days.";
  return (lang==="fa" ?
    "سناریوی هر متر زیربنا با ۵۰ کیلو میلگرد ۱۴ و ۱۷۵ کیلو سیمان تیپ ۲، حدود "+number(cost,lang)+" تومان برای این دو قلم است. زمین، دستمزد و سایر هزینه‌ها جدا هستند. رشد مصالح به‌تنهایی افزایش قیمت فروش را پیش‌بینی نمی‌کند." :
    "A scenario with 50 kg of 14 mm rebar and 175 kg of type 2 cement costs about "+number(cost,lang)+" tomans per m² for those two inputs. Land, labor and other costs are separate. Materials alone cannot predict selling prices.")+rate;
}
export function captureDate(iso,lang) {
  return new Intl.DateTimeFormat(lang,{timeZone:"Asia/Tehran",dateStyle:"short",timeStyle:"short"}).format(new Date(iso));
}
export function feedStatus(data,feed,lang) {
  const state=data.checks?.[feedKey(feed)]?.status??"baseline";
  const labels=lang==="fa"?{ok:"دریافت شد",partial:"دریافت ناقص",unavailable:"آخرین دریافت ناموفق",baseline:"نسخهٔ ذخیره‌شده"}:
    {ok:"Received",partial:"Partial update",unavailable:"Latest check failed",baseline:"Saved snapshot"};
  const old=Date.now()-Date.parse(data.feeds[feed].retrieved_at)>2*86400000;
  return labels[state]+(old?(lang==="fa"?" · قدیمی":" · stale"):"");
}
const groupMatch={
  cars:/خودرو|ماشین|اتومبیل|\bcars?\b|vehicles?/,
  materials:/مصالح|ساخت ?و ?ساز|هزینه ساخت|ساختمانی|building materials|construction/,
  housing:/مسکن|آپارتمان|(?:قیمت|متری|گرونی|گرانی|بازار|بهای) (?:خونه|خانه|ملک)|(?:خونه|خانه|ملک) (?:متری|گر[او]ن)|قیمت متری|housing|apartments?|(?:home|house) prices?/,
};
export function sectorAnswer(question,lang,data=initialEconomy) {
  const q=normalize(question.toLowerCase());
  const fa=lang==="fa";
  const t=(a,b)=>fa?a:b;
  const housing=groupMatch.housing.test(q);
  const construction=groupMatch.materials.test(q) || Object.values(items.materials).some(item=>item.match.test(q));
  const chosen=[];
  for (const [group,config] of Object.entries(categories)) {
    const candidates=config.feeds.flatMap(feed=>Object.entries(items[feed]).map(([id,item])=>({feed,id,item})));
    const matches=candidates.filter(({item})=>item.match?item.match.test(q):
      (q.replaceAll(" ","").includes(normalize(item.fa).replaceAll(" ",""))||q.includes(item.en.toLowerCase())) &&
      (housing || /متری|هر متر|قیمت خونه|قیمت خانه|چنده|ملک|m²|per meter/.test(q)));
    if (matches.length) chosen.push(...matches);
    else if (groupMatch[group].test(q)) {
      if (housing && construction && group!=="cars")
        chosen.push(...candidates.filter(r=>["tehran","rebar","cement"].includes(r.id)));
      else chosen.push(...candidates);
    }
  }
  if (!chosen.length) return null;
  const lines=[], citations=[], groups=new Set(chosen.map(r=>r.feed));
  const days=/ماه|30 روز|30 days|month/.test(q)?30:/هفته|7 روز|week|7 days/.test(q)?7:1;
  let partial=false;
  if (/فردا|پیش بینی|آینده|دیروز|هفته قبل|ماه قبل|پارسال|tomorrow|forecast|yesterday|last month/.test(q)) {
    partial=true;
    lines.push(t("فقط آخرین مشاهده و تغییرات قابل مقایسه را دارم.","Only the latest observation and comparable changes are available."));
  }
  for (const feed of groups) {
    const snapshot=data.feeds[feed];
    const titles={
      cars:t("خودروی صفر · بازار آزاد","New cars · market estimates"),
      materials:t("مصالح · بازار تهران و بورس کالا","Materials · Tehran market and commodity exchange"),
      cities:t("شهرها · میانهٔ قیمت آگهی، نه معامله","Cities · median asking prices"),
      neighborhoods:t("محله‌های تهران · میانهٔ قیمت آگهی، نه معامله","Tehran neighborhoods · median asking prices"),
    };
    lines.push("**"+titles[feed]+"** · "+t("دریافت ","Captured ")+captureDate(snapshot.retrieved_at,lang)+" · "+feedStatus(data,feed,lang));
    const provider=sources[feed];
    citations.push({...provider,retrieved_at:snapshot.retrieved_at,payload_sha256:snapshot.payload_sha256});
    if (data.checks?.[feedKey(feed)]?.status!=="ok") partial=true;
    for (const {id,item} of chosen.filter(r=>r.feed===feed)) {
      const row=snapshot.values[id];
      if (!row) {partial=true;lines.push("- "+itemName(item,lang)+" · —");continue;}
      const model=row.modelYear?" "+t("مدل ","MY ")+row.modelYear:"";
      const unit=unitLabel(feed,item,lang);
      const growth=move(snapshot,id,days);
      const extra=row.offers?" · "+number(row.offers,lang)+t(" آگهی"," listings"):"";
      const stale=row.retained_at?t(" · دریافت قبلی "," · retained ")+captureDate(row.retained_at,lang):"";
      const date=row.date?" · "+row.date:"";
      const delta=growth==null?"":" · "+days+t(" روز "," d ")+percent(growth,lang);
      lines.push("- "+itemName(item,lang)+model+" · "+number(row.price,lang)+t(" تومان/"," tomans/")+unit+extra+date+delta+stale);
      if (growth==null && /رشد|تغییر|گر[او]ن|تورم|change|increase/.test(q)) partial=true;
    }
  }
  if (groups.has("materials") || (housing && /اثر|تاثیر|تأثیر|علت|رشد|گر[او]ن|impact|rise/.test(q))) {
    lines.push(frameExample(data.feeds.materials,lang,days));
    if (!groups.has("materials")) citations.push(sources.materials);
    citations.push(scenarioSource);
  }
  if (partial && /رشد|تغییر|گر[او]ن|تورم|change|increase/.test(q))
    lines.push(t("تغییر را فقط برای دو مشاهدهٔ هم‌سنخ با فاصلهٔ دقیق "+days+" روز نشان می‌دهم. نبود تغییر در متن به معنی صفر نیست.",
      "Changes require comparable observations exactly "+days+" days apart. Omitted rates are unknown."));
  return {method:"deterministic_evidence",status:partial?"partial":"answered",context:null,answer:lines.join("\n\n"),citations};
}
