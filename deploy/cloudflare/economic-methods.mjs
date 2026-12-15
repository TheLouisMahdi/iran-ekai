// References describe the method only. Iranian observations have separate citations.
function method(name,url,formula,fa,en,inputsFa,inputsEn) {
  return {reference:{name,url,kind:"methodology"},formula,fa,en,inputsFa,inputsEn};
}

export const methods={
  fisher:method("FRED · Fisher equation","https://fred.stlouisfed.org/blog/2022/05/constructing-ex-ante-real-interest-rates-on-fred/",
    "r = (1 + i) / (1 + π) − 1",
    "در رابطهٔ فیشر، یک به نرخ اسمی و یک به نرخ تورم همان دوره اضافه می‌کنیم. حاصل اول را بر دومی تقسیم می‌کنیم و از نسبت به‌دست‌آمده یک کم می‌کنیم. نرخ‌ها در فرمول اعشاری‌اند. با تورم انتظاری نتیجه مشروط است. با تورم محقق‌شده بازده گذشته را می‌سنجیم.",
    "Exact Fisher relation. Compare gross nominal return with the price factor for the same period. Expected inflation gives a conditional rate, realized inflation a retrospective one.",
    "بازده اسمی مؤثر و تورم همان دوره را به درصد بدهید، مثلاً سود ۲۳ درصد و تورم ۴۰ درصد.",
    "Give the effective nominal return and inflation for the same period, both in percent."),
  wage:method("BLS · Real income","https://www.bls.gov/cpi/factsheets/income.htm",
    "g = (W₁ / W₀) / (1 + π) − 1",
    "رشد واقعی دستمزد. حقوق پایان دوره را به قیمت ابتدای دوره برمی‌گردانیم. دو حقوق باید هر دو خالص یا هر دو ناخالص و برای ساعات کار مشابه باشند.",
    "Real wage growth deflates the new wage into base-period money. Compare like hours and the same pay definition.",
    "حقوق قبلی و جدید به تومان و درصد تورم همان بازه را بدهید، یا درصد رشد حقوق و تورم را بگویید.",
    "Supply old and new wages in tomans or nominal wage growth, plus inflation over the same interval."),
  annuity:method("Mathematics of Finance · Ordinary annuity §2.4","https://openlibrary-repo.ecampusontario.ca/jspui/bitstream/123456789/2360/4/Mathematics-of-Finance-1731072398._print.pdf#page=209",
    "PMT = P × j / (1 − (1 + j)⁻ⁿ),  j = 0 ⇒ PMT = P / n",
    "قسط مساوی وام با ماندهٔ نزولی. پرداخت در پایان هر ماه است. نرخ ثابت و بدون کارمزد، دورهٔ تنفس یا پرداخت نهایی متفاوت فرض می‌شود. قرارداد بانک ممکن است روش دیگری داشته باشد.",
    "Level end-of-month payments on a declining balance. Fixed rate, no fees, grace period or balloon. Actual contract rules may differ.",
    "اصل وام به تومان، نرخ اسمی سالانه یا نرخ ماهانه و تعداد ماه را بنویسید.",
    "Give principal in tomans, nominal annual or monthly rate, and term in months."),
  dti:method("CFPB · Debt-to-income ratio","https://www.consumerfinance.gov/ask-cfpb/what-is-a-debt-to-income-ratio-en-1791/",
    "DTI = D / Y",
    "نسبت بدهی به درآمد از تقسیم مجموع پرداخت ماهانهٔ بدهی‌ها بر درآمد ناخالص ماهانه به دست می‌آید. اگر تنها یک قسط را وارد کنی، فقط سهم آن قسط را می‌بینی. از این نسبت نمی‌توان تأیید وام در ایران را نتیجه گرفت.",
    "Monthly debt payments divided by gross monthly income. A single payment measures only its own share. No Iranian underwriting threshold is assumed.",
    "جمع اقساط ماهانه و درآمد ناخالص ماهانه را جداگانه و با واحد پول بنویسید.",
    "Label monthly debt payments and gross monthly income with currency units."),
  npv:method("OpenStax · Net present value","https://openstax.org/books/principles-finance/pages/16-2-net-present-value-npv-method",
    "NPV = −C₀ + Σ CFₜ / (1 + k)ᵗ",
    "ارزش فعلی خالص، دریافت‌های خالص آینده را با نرخ تنزیل هر دوره به امروز برمی‌گرداند و هزینهٔ اولیه را کم می‌کند. جریان‌های اسمی به نرخ اسمی و جریان‌های واقعی به نرخ واقعی نیاز دارند. نرخ تنزیل لزوماً تورم نیست.",
    "Discount each end-of-period net flow at the matching rate and subtract the initial outlay. Match nominal flows with nominal rates and real flows with real rates. Inflation is not automatically the discount rate.",
    "مثلاً بنویس «ارزش فعلی خالص با هزینه اولیه ۱۰۰ میلیون، جریان نقدی ۶۰ میلیون و ۷۰ میلیون و نرخ تنزیل ۲۰ درصد». هر جریان برای پایان یک دوره است.",
    "Give an initial cost, signed cash flows in order with currency units, and the discount rate per period."),
  power:method("BLS · Purchasing power","https://www.bls.gov/cpi/factsheets/purchasing-power-constant-dollars.htm",
    "Vₜ = Aₜ × CPI₀ / CPIₜ",
    "قدرت خرید هر پرداخت را با نسبت شاخص ماه مبنا به ماه پرداخت می‌سنجیم. بهرهٔ داخل قسط دوباره کسر نمی‌شود. سبک‌تر شدن پرداخت به قیمت ثابت الزاماً به معنی کاهش سهم آن از درآمد نیست.",
    "Deflate each payment by the price index relative to origination. Never deduct embedded interest twice. Lower real payments need not mean less strain on income.",
    "مبلغ و دو ماه شمسی، یا قسط ثابت، مدت و نرخ تورم فرضی را بدهید.",
    "Give an amount and two Solar Hijri months, or a fixed payment, term and assumed inflation."),
  basket:method("IMF · CPI Manual, fixed basket","https://www.imf.org/-/media/Files/Data/CPI/cpi-manual-concepts-and-methods.ashx#page=212",
    "I = Σ pₜqᵦ / Σ p₀qᵦ",
    "شاخص سبد ثابت به روش لو، هزینهٔ مقادیر ثابت را در دو دوره مقایسه می‌کند. سبد محدود خوراکی نمایندهٔ همهٔ هزینه‌های خانوار نیست.",
    "A Lowe-type fixed basket compares costs of unchanged quantities. The food subset cannot represent every household expense.",
    "دو ماه شمسی قابل مقایسه و مقادیر ثابت لازم است.","Use comparable Solar Hijri months and fixed quantities."),
  evaluation:method("Hyndman & Athanasopoulos · Time series cross-validation","https://otexts.com/fpptr/tscv.html",
    "MAE = Σ |yₜ − ŷₜ| / n",
    "برای سنجش پیش‌بینی، هر بار فقط داده‌های قبل از تاریخ صدور را به کار می‌بریم. خطای مطلق متوسط را با ثابت ماندن قیمت در همان افق مقایسه می‌کنیم. خطای گذشته تضمین دقت آینده نیست.",
    "Evaluate at successive forecast origins using only earlier observations. Compare absolute errors against persistence for the same horizon. Historical performance does not guarantee future accuracy.",
    "دارایی و افق زمانی را مشخص کنید.","Specify target and forecast horizon."),
};

export function methodology(key) {
  if (!Object.hasOwn(methods,key)) throw Error("unknown_economic_model");
  const {reference,formula,en,inputsEn}=methods[key];
  return {data:{model:key,formula,interpretation:en,requires:inputsEn},evidence:[reference]};
}
