# قدرت خرید پول و اقساط در ایران

[ماشین‌حساب عمومی](https://thelouismahdi.github.io/iran-ekai/power.html) · [پرسش از دستیار](https://thelouismahdi.github.io/iran-ekai/chat.html)

## کاربرد

- «ارزش واقعی ۵۰ میلیون تومان از اردیبهشت تا آبان ۱۴۰۵ چقدر تغییر کرد؟»
- «وام ۵۰ میلیون، قسط ۱ میلیون از شهریور تا آبان ۱۴۰۵ چه ارزشی داشت؟»
- «وام ۵۰ میلیون، قسط ماهی ۱ میلیون برای ۶۰ ماه با تورم سالانه ۴۰ درصد»

ماشین‌حساب ورودی‌ها را به تومان در مرورگر نگه می‌دارد و فقط آرشیو عمومی را از سرور می‌خواند. چت متن سؤال را به سرویس عمومی می‌فرستد. تاریخ‌ها ماه شمسی‌اند. اگر تاریخ دریافت وام مشخص نباشد، دستیار می‌تواند مثالی از دو ماه اخیر آرشیو بزند. برای اقساط آینده باید نرخ و مدت فرضی معلوم باشد.

## محاسبه

اگر شاخص ماه مبنا I₀، شاخص ماه پرداخت Iₜ و مبلغ اسمی A باشد، مبلغ به قیمت مبنا برابر A × I₀ / Iₜ است. افت قدرت خرید از تفریق این مبلغ از A به دست می‌آید. مبلغ لازم برای حفظ قدرت خرید اولیه A × Iₜ / I₀ است. برای نمونه با افزایش ۵۰ درصدی قیمت‌ها، قدرت خرید یک‌سوم کاهش می‌یابد. [روش محاسبهٔ مبالغ ثابت در BLS](https://www.bls.gov/cpi/factsheets/purchasing-power-constant-dollars.htm) و [تعدیل سری‌های اسمی در FRED](https://fred.stlouisfed.org/blog/2022/11/fred-gets-real-unless-you-want-to-keep-it-nominal)

قسط اول یک ماه بعد از دریافت وام است. مبلغ هر قسط شامل بهرهٔ قرارداد فرض می‌شود. برای نرخ سالانهٔ مؤثر r به صورت اعشاری، ضریب قیمت ماه t برابر (1+r)^(t/12) است. برای نرخ ماهانه، توان برابر t است. جمع ارزش واقعی اقساط فقط مربوط به بازهٔ انتخابی است. این جمع به‌تنهایی نرخ مؤثر وام، هزینهٔ فرصت سرمایه یا ماندهٔ اصل بدهی را نشان نمی‌دهد. برای تشخیص این موارد کارمزد، پیش‌پرداخت، تاریخ‌های واقعی و جدول بازپرداخت اهمیت دارند. [ارزش زمانی جریان پرداخت در OpenStax](https://openstax.org/books/principles-managerial-accounting/pages/11-3-explain-the-time-value-of-money-and-calculate-present-and-future-values-of-lump-sums-and-annuities) و [تفکیک اصل و سود در CFPB](https://www.consumerfinance.gov/ask-cfpb/what-is-amortization-and-how-could-it-affect-my-auto-loan-en-771/)

- آمار ماهانه از ارزش واقعی پرداخت‌های بازه محاسبه می‌شود. ماه مبنا حذف می‌شود. اگر یک ماه قسط فاقد شاخص باشد جمع ناقص ارائه نمی‌شود.
- دامنهٔ کالاها بر پایهٔ افت قدرت خرید مبلغ اولیه در برابر هر خوراکی دارای دو قیمت سازگار است. میانگین حسابی با وزن برابر محاسبه می‌شود. تعداد اقلام نمایش داده می‌شود. سبد ۷ قلمی با مقدار ثابت، دلار و شاخص ملی در این میانگین وارد نمی‌شوند. این دامنه فاصلهٔ اطمینان یا پیش‌بینی نیست.
- در سناریوی آینده از یک نرخ فرضی ثابت استفاده می‌شود. تغییر مسیر تورم آینده، مقدار واقعی پرداخت را تغییر می‌دهد.

## منشأ شاخص و بازنگری

آرشیو پایه در ۱۵ دسامبر ۲۰۲۶ از آبان ۱۴۰۳ تا آبان ۱۴۰۵ بررسی شد. سطح شاخص ملی مرکز آمار ایران با مبنای ۱۴۰۰ استفاده شده است. [سند مهر ۱۴۰۵ مرکز آمار](https://amar.org.ir/Portals/0/Articles/shg0507.pdf) به بازنشر اولویت دارد. بخش تاریخی از [بازنشر سنجه از سری مرکز آمار از طریق IMF](https://sanjehnews.com/fa/numbers/monitor/inflation) آمده است. برای اردیبهشت ۱۴۰۵ رقم ۶۱۹٫۶ در [گزارش آگاه](https://agah.news/news/252598/detail) به جای رقم ۶۱۹٫۳ سری بازنگری‌شده لحاظ شد. این تفاوت روی محاسبات همان ماه اثر دارد. رقم ۷۹۷٫۵ آبان ۱۴۰۵ از [بازنشر داخلی گزارش مرکز آمار](https://negaheiraniannews.ir/تورم-سالانه-آبان-۱۴۰۵-به-۸۰۱-درصد-رسیده-خانوارها-هر-ماه-۴۷-درصد-بیشتر-هزینه-کردند) آمده است. بنابراین آخرین ماه ماشین‌حساب ممکن است جلوتر از آخرین سند رسمی در صفحهٔ بازار باشد.

سرویس، ماه‌های تازهٔ پذیرفته‌شده در پایش خودکار مرکز آمار و بازنشر مهر را نگه می‌دارد. منبع اصلی ماه مشابه به بازنشر تقدم دارد. تعریف شاخص و سال پایه باید سازگار بمانند. تاریخچهٔ بازسازی‌شده برای بازآزمایی پیش‌بینی‌های گذشته استفاده نمی‌شود.

## آموزش و ارزیابی

مدل رگرسیون لجستیک چندکلاسه از سه‌حرفی‌های متنی برای تشخیص سؤال پول، قسط یا موضوع دیگر استفاده می‌کند. مسیر عمومی پس از تشخیص، مبلغ و دوره و واحدها را با قواعد مشخص بررسی می‌کند. محاسبات عددی قطعی‌اند. با اجرای `node deploy/cloudflare/scripts/train-power.mjs` می‌توان مدل را از ۸۵ نمونهٔ نوشته‌شده برای این کار بازتولید کرد. آزمون جداگانهٔ ۲۴ عبارتی هر ۲۴ مورد را درست تشخیص داد. این آزمون کوچک دقت کاربرد واقعی، توان حسابداری عمومی یا اعتبار پیش‌بینی بازار را تعیین نمی‌کند. مدل‌های پیش‌بینی ارز و طلا تغییر نکرده‌اند.

## زمینه‌های مرتبط برای بررسی‌های بعدی

| موضوع | سؤال قابل بررسی |
| --- | --- |
| [تورم شخصی و وزن هزینه‌های خانوار](https://www.ons.gov.uk/economy/inflationandpriceindices/articles/howisinflationaffectingyourhouseholdcosts/latest) | سهم متفاوت اجاره و غذا چه اثری بر افت قدرت خرید دارد؟ |
| [دستمزد حقیقی](https://ilostat.ilo.org/methods/concepts-and-definitions/description-wages-and-working-time-statistics/) | افزایش حقوق چقدر از افت قدرت خرید را جبران کرده است؟ |
| [بار بازپرداخت بدهی](https://www.bis.org/statistics/tables_g.pdf#page=1) | اگر درآمد ثابت بماند، سهم قسط از درآمد چه تغییری می‌کند؟ |
| [نرخ واقعی بهره](https://www.stlouisfed.org/publications/page-one-economics/2023/01/03/adjusting-for-inflation) | هزینهٔ وام پس از تعدیل تورم چقدر است؟ |
| [هزینهٔ مؤثر وام و کارمزد](https://www.consumerfinance.gov/ask-cfpb/what-is-the-difference-between-a-loan-interest-rate-and-the-apr-en-733/) | دو پیشنهاد با سود اسمی مشابه از نظر جریان نقدی چقدر تفاوت دارند؟ |
| [بازبیان اقلام حسابداری در تورم بالا](https://www.ifrs.org/issued-standards/list-of-standards/ias-29-financial-reporting-in-hyperinflationary-economies/) | چگونه گزارش‌های مالی در دوره‌های متفاوت قابل مقایسه می‌شوند؟ تشخیص شمول استاندارد به بررسی مستقل نیاز دارد. |

## ۱۸ جست‌وجوی انگلیسی انجام‌شده

1. `site:bls.gov consumer price index purchasing power constant dollars deflating nominal amounts`
2. `site:stlouisfed.org real interest rates exact fisher equation inflation nominal interest loan`
3. `site:imf.org inflation redistributes debt borrowers fixed nominal repayments real value debt`
4. `site:ecb.europa.eu inflation household debt real value fixed interest payments loan borrowers`
5. `site:bankofengland.co.uk inflation calculator purchasing power how calculated ratio price index`
6. `site:bls.gov CPI personal inflation experience substitution consumer basket limitations`
7. `site:ons.gov.uk personal inflation calculator household spending weights differences`
8. `site:ecb.europa.eu inflation calculator monthly annual change compounding index levels`
9. `site:openstax.org finance present value annuity loan installment ordinary end period payments`
10. `site:consumerfinance.gov amortization principal and interest fixed monthly payments loan`
11. `site:consumerfinance.gov APR interest rate loan fees payment comparison`
12. `site:worldbank.org real interest rate inflation adjusted GDP deflator definition`
13. `site:imf.org CPI manual 2020 index construction basket weights base period relative price changes`
14. `site:fred.stlouisfed.org use CPI convert nominal real deflate time series`
15. `site:bis.org inflation debt service ratio household income fixed nominal payments debt burden`
16. `site:ilo.org real wages CPI purchasing power nominal wages deflating`
17. `site:ifrs.org IAS 29 hyperinflationary restatement monetary items purchasing power index`
18. `site:imf.org Iran consumer price index Statistical Center of Iran monthly index urban rural base year`
