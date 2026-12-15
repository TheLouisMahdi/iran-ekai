import { normalize, months, persianPeriod } from "./persian.mjs";
import { download, sha256 } from "./retrieval.mjs";
import { sources, items } from "./sector-catalog.mjs";

const text = value=>normalize(value.replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/g," "));
const rows = html=>html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi);
const cells = row=>Array.from(row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),m=>text(m[1]));
function integer(value) {
  if (!/^(?:[1-9]\d{0,2}(?:[,٬]\d{3})+|[1-9]\d*)$/.test(value)) return null;
  const n=Number(value.replaceAll(",","").replaceAll("٬",""));
  return Number.isSafeInteger(n) && n<1e14 ? n : null;
}
const dayClock = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn",{
  timeZone:"Asia/Tehran",day:"2-digit",
});
function sourceDay(value,now) {
  if (!value) return null;
  const [d,m,y]=normalize(value).split(" ");
  const month=months.indexOf(m)+1;
  const date=y+"-"+String(month).padStart(2,"0")+"-"+d.padStart(2,"0");
  if (!/^14\d\d$/.test(y) || !month || !/^\d{1,2}$/.test(d) ||
      +d<1 || +d>(month>6?30:31) || date>persianPeriod(now)+"-"+dayClock.format(now)) return null;
  return date;
}
function put(result,id,row) {
  if (result[id] && JSON.stringify(result[id])!==JSON.stringify(row)) throw Error("conflicting_rows");
  result[id]=row;
}

export function parseMaterials(html,now) {
  const result={};
  for (const [,code,body] of html.matchAll(/<li\b[^>]*data-s="([A-Z_0-9]+)"[^>]*>([\s\S]*?)<\/li>/g)) {
    const match=Object.entries(items.materials).find(([,v])=>v.code===code);
    if (!match) continue;
    const [id,item]=match;
    const price=integer(normalize(body.match(/data-f="p">([^<]+)</)?.[1]??""));
    const date=sourceDay(body.match(/title="تاریخ این نرخ: ([^"]+)"/)?.[1],now);
    const expected=item.ton?"تومان/تن":"تومان/کیلو";
    if (!date || !price || body.match(/data-f="u">([^<]+)</)?.[1]!==expected ||
        normalize(body.match(/<b>([^<]+)<\/b>/)?.[1]??"")!==normalize(item.fa)) continue;
    const venue=body.match(/data-f="alt">([^<]+)</)?.[1];
    if (venue!==(id==="cement" || id==="bitumen" ? "بورس کالا" : "بازار تهران")) continue;
    put(result,id,{price,date});
  }
  return result;
}

export function parseHousing(html,now,feed) {
  const result={};
  const neighborhoods=feed==="neighborhoods";
  if (!html.includes("میانه") || !html.includes("آگهی") || html.includes("ریال") ||
      (neighborhoods ? !html.includes("میلیون تومان") : !text(html).includes("شهر میانه هر متر آپارتمان تعداد آگهی")) ||
      !html.includes(neighborhoods?"قیمت آپارتمان در تهران":"قیمت مسکن در شهرهای ایران")) throw Error("housing_scope");
  const date=sourceDay(text(html).match(/آخرین به روزرسانی: (\d+ \S+ \d{4})/)?.[1],now);
  if (neighborhoods && !date) throw Error("missing_housing_date");
  for (const [,row] of rows(html)) {
    const [name,price,count]=cells(row);
    const match=Object.entries(items[feed]).find(([,v])=>normalize(v.fa)===name);
    const millions=price?.match(/^(\d{1,5}(?:\.\d{1,3})?) میلیون$/);
    const offers=integer(count);
    if (!match || !millions || !(offers>=20) || !(+millions[1]>0)) continue;
    put(result,match[0],{price:Math.round(+millions[1]*1e6),offers,date});
  }
  return result;
}

// The city list abbreviates the unit to "million". Verify against the explicitly
// denominated Tehran page before accepting a cross-city snapshot.
export function verifyHousing(cities,neighborhoods) {
  if (!neighborhoods?.tehran_toman || cities.values.tehran?.price!==neighborhoods.tehran_toman)
    throw Error("housing_unit_or_vintage_mismatch");
}

export function parseCars(html,now) {
  const result={};
  const year=Number(persianPeriod(now).slice(0,4));
  let marketColumn=false;
  for (const [,row] of rows(html)) {
    if (row.includes("<th")) {
      marketColumn=text(row)==="نام خودرو قیمت کارخانه قیمت بازار";
      continue;
    }
    if (!marketColumn) continue;
    const [description,,market]=cells(row);
    const model=description?.match(/^(.+) مدل (14\d{2})(?: (.*))?$/);
    if (!model || +model[2]>year || +model[2]<year-1) continue;
    const match=Object.entries(items.cars).find(([,item])=>
      normalize(item.fa)===model[1] && normalize(item.suffix??"")===(model[3]??""));
    if (!match) continue;
    const quote=market?.match(/^([\d,٬]+) تومان .*?(\d+) (دقیقه|ساعت|روز) پیش$/);
    if (!quote) continue;
    const age=Number(quote[2])*({"دقیقه":1,"ساعت":60,"روز":1440})[quote[3]];
    const price=integer(quote[1]);
    if (!price || age>2880) continue;
    const id=match[0], modelYear=+model[2];
    if (result[id]?.modelYear>modelYear) continue;
    if (result[id]?.modelYear===modelYear && result[id].price!==price) throw Error("conflicting_car_price");
    result[id]={price,modelYear,age_minutes_at_capture:age};
  }
  return result;
}

export async function collectSector(feed,read=download,now=Date.now) {
  const bytes=await read(sources[feed].url,feed==="cars"?2000000:300000,18000,/^text\/html\b/i);
  const captured=now();
  const html=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  const parse=feed==="cars"?parseCars:feed==="materials"?parseMaterials:parseHousing;
  const values=parse(html,captured,feed);
  if (!Object.keys(values).length) throw Error("no_matching_prices");
  const record={values,retrieved_at:new Date(captured).toISOString(),payload_sha256:await sha256(bytes)};
  if (feed==="neighborhoods") {
    const median=text(html).match(/میانه قیمت هر متر مربع آپارتمان در تهران (\d+(?:\.\d+)?) میلیون تومان/);
    if (!median) throw Error("tehran_median_missing");
    record.tehran_toman=Math.round(Number(median[1])*1e6);
  }
  return record;
}
