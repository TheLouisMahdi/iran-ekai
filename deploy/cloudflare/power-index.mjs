// Reviewed 2026-12-15. Index levels, not rates. The historical reconstruction
// is for current purchasing-power comparisons, never as an as-of prediction input.
const archive = "https://sanjehnews.com/fa/numbers/monitor/inflation";
const initial = [279.5, 285.1, 293.4, 305.5, 315.7, 328.1, 336.9, 348.1, 360.2, 370.5, 384.6, 403.8, 417.5, 435.1, 469.4, 513.6, 542.3, 569.3, 619.3, 656.4, 676.9, 700.1, 729.8, 761.8];
const initialSource = {name:"سنجه · SCI via IMF (secondary)",url:archive};
const reports = {
  "1405-02": {index:619.6, name:"آگاه · SCI (secondary)", url:"https://agah.news/news/252598/detail"},
  "1405-07": {index:761.8, name:"مرکز آمار ایران · SCI", url:"https://amar.org.ir/Portals/0/Articles/shg0507.pdf", original:true},
  "1405-08": {index:797.5, name:"نگاه ایرانیان · SCI (secondary)", url:"https://negaheiraniannews.ir/تورم-سالانه-آبان-۱۴۰۵-به-۸۰۱-درصد-رسیده-خانوارها-هر-ماه-۴۷-درصد-بیشتر-هزینه-کردند"},
};

export function offsetMonth(period,n) {
  if (!/^1[34]\d{2}-(0[1-9]|1[0-2])$/.test(period) || !Number.isInteger(n)) throw Error("period");
  const index=Number(period.slice(0,4))*12+Number(period.slice(-2))-1+n;
  return Math.floor(index/12)+"-"+String(index%12+1).padStart(2,"0");
}

export function nationalHistory(state={}) {
  const rows=Object.fromEntries(initial.map((index,i)=>[offsetMonth("1403-08",i),{...initialSource,index}]));
  Object.assign(rows,reports);
  for (const r of [...Object.values(state?.powerHistory??{}),state?.republication,state?.latest]) {
    if (!r || !/^14\d{2}-(0[1-9]|1[0-2])$/.test(r.period) || r.scope!=="national_households" ||
        !(Number(r.index)>0 && Number.isFinite(+r.index)) || !r.source_url) continue;
    const original=r.base_year===1400 && /^https:\/\/(?:www\.)?amar\.org\.ir\//.test(r.source_url);
    if (!original && (rows[r.period]?.original || r.verification!=="attributed_republication" ||
        !r.source_url.startsWith("https://www.mehrnews.com/") || (r.base_year && r.base_year!==1400))) continue;
    rows[r.period]={index:+r.index,original,name:original?"مرکز آمار ایران · SCI":"مهر · SCI (secondary)",url:r.source_url};
  }
  return rows;
}
