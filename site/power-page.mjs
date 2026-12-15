export function powerPage(lang) {
 const t=(fa,en)=>lang==="fa"?fa:en;
 const field=(name,label,value)=>`<label>${label}<input name="${name}" dir="ltr" inputmode="decimal" maxlength="24" value="${value}" required></label>`;
 const menu=(name,label,items=[])=>`<label>${label}<select name="${name}">${items.map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>`;
 const title=t("قدرت خرید پول و اقساط","Money and loan payments");
 return `<div class="page-heading"><h1>${title}</h1></div>
 <div class="power-layout"><article class="panel data-panel">
 <form id="power-form" novalidate>
 ${menu("mode",t("محاسبه","Calculation"),[["loan",t("وام با قسط ثابت","Fixed loan payments")],["cash",t("ارزش پول نقد","Cash purchasing power")]])}
 ${field("amount",t("مبلغ اولیه (تومان)","Initial amount (tomans)"),"50,000,000")}
 ${field("payment",t("هر قسط با احتساب سود (تومان)","Payment including interest (tomans)"),"1,000,000")}
 ${menu("basis",t("مبنای قیمت","Price basis"),[["national",t("شاخص ملی با بازنشرها","National CPI incl. secondary reports")],["basket",t("سبد ثابت ۷ خوراکی","Fixed basket of 7 foods")],["annual",t("فرض تورم سالانهٔ مؤثر","Assumed effective annual inflation")],["monthly",t("فرض تورم ماهانه","Assumed monthly inflation")]])}
 ${menu("from",t("ماه مبنا","Base month"))}${menu("to",t("پایان بازه","Through"))}
 ${field("rate",t("تورم فرضی (درصد)","Assumed inflation (%)"),"")}${field("months",t("تعداد ماه","Months"),"12")}
 <button type="submit">${t("محاسبه","Calculate")}</button>
 </form>
 <p>${t("مبلغ‌ها فقط در این صفحه محاسبه می‌شوند. برای قسط اول، ماه بعد از دریافت وام در نظر گرفته شده است.","Amounts stay in this page. First payment is one month after origination.")}</p>
 <p id="power-status" role="status"></p></article>
 <div class="data-stack"><div id="power-result" aria-live="polite"></div>
 <article class="panel data-panel"><details><summary>${t("روش محاسبه و محدودیت‌ها","How the calculation works")}</summary>
 <p>${t("ارزش واقعی هر مبلغ برابر مبلغ اسمی ضرب در شاخص ماه مبنا و تقسیم بر شاخص ماه پرداخت است. برای جبران افزایش قیمت‌ها، همین نسبت معکوس می‌شود. تورم سالانه با ریشهٔ دوازدهم به رشد ماهانه تبدیل می‌شود.","Real value equals nominal amount times base index divided by the payment month index. Maintaining buying power reverses this ratio. Annual inflation is compounded using the twelfth root.")}</p>
 <p>${t("سود وام دوباره کسر نمی‌شود. مجموع واقعی اقساط هزینهٔ پرداخت‌ها به قیمت ثابت است. برای سنجش فشار قسط باید تغییر درآمد را هم دانست. مبلغ وام به‌تنهایی مدت یا ماندهٔ بدهی را مشخص نمی‌کند.","Interest is included once. Totals are constant-price payments. Affordability depends on income. Loan term and remaining debt cannot be inferred from the amount alone.")}</p>
 <p>${t("شاخص ملی از اسناد مرکز آمار و بازنشرهای مشخص‌شده به دست می‌آید. مقایسهٔ خوراکی‌ها فقط شامل اقلام با دو قیمت معتبر است و هر قلم یک رأی دارد. دلار مستقل محاسبه می‌شود.","CPI uses SCI and attributed secondary reports. Only foods with two valid prices enter the equally weighted comparison. USD is separate.")}</p></details></article>
 </div></div>`;
}

export const powerStyle=`
.power-layout{display:grid;grid-template-columns:minmax(245px, .8fr) minmax(0, 2fr);gap:1rem;align-items:start}
#power-form,#power-result{display:grid;gap:.9rem;min-width:0}
#power-form label:not([hidden]){display:grid;gap:.3rem;font-size:.86rem;font-weight:600}
#power-form :is(select,input,button){width:100%;padding:.65rem .7rem;border-radius:.6rem;border:1px solid #b5c8d3;color:var(--dark);background:white;font:inherit;min-width:0}
#power-form button{background:#126785;color:white;font-weight:700;cursor:pointer}
#power-result h2{font-size:1.05rem}
#power-result article{min-width:0}
#power-result .power-hero{background:#143f50;color:white;border:0}
#power-result .power-hero p{color:#d3e9ee;font-size:.94rem}
.power-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.6rem}
.power-tiles div{background:#ecf5f7;color:#194657;border-radius:.7rem;padding:.8rem}
.power-tiles span,.power-tiles small{display:block;font-size:.8rem}
.power-tiles strong{display:block;font-size:clamp(1rem,1.5vw,1.42rem);overflow-wrap:anywhere;margin:.2rem 0;font-variant-numeric:tabular-nums}
#power-result table{width:100%;min-width:440px}
#power-result .amount-bar{width:100%;height:.42rem;accent-color:#068879;display:block}
#power-result a{overflow-wrap:anywhere}
#power-result details summary{cursor:pointer;font-weight:600}
@media(max-width:850px){.power-layout{grid-template-columns:minmax(0,1fr)}#power-form{grid-template-columns:repeat(2,minmax(0,1fr))}#power-form label{min-width:0}#power-form button{grid-column:1/-1}}
@media(max-width:560px){.power-tiles{grid-template-columns:1fr}.power-tiles div{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;justify-content:space-between;padding:.55rem}#power-form{grid-template-columns:minmax(0,1fr)}.site-nav a svg{display:none}.site-nav a{font-size:.75rem}}
`;
