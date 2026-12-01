const money = amount => Number.isFinite(amount) && Math.abs(amount) <= 1e14;
const count = n => Number.isInteger(n) && n >= 1 && n <= 600;
const rate = n => Number.isFinite(n) && n > -100 && n <= 100;
const nonnegative = n => money(n) && n >= 0;
const positive = n => money(n) && n > 0;
const flowSeries = values => Array.isArray(values) && values.length >= 2 && values.length <= 60 && values.every(money);
const sum = values => values.reduce((total, value) => total + value, 0);

const definitions = {
  gross_margin: {
    inputs:{ sales:positive, cogs:nonnegative }, topic:"margin", formula:"gross_profit = sales − cogs; gross_margin_percent = gross_profit ÷ sales × 100",
    run:({sales,cogs})=>({gross_profit:sales-cogs,gross_margin_percent:(sales-cogs)/sales*100}),
  },
  net_margin: {
    inputs:{ sales:positive, net_income:money }, topic:"margin", formula:"net_margin_percent = net_income ÷ sales × 100",
    run:({sales,net_income})=>({net_margin_percent:net_income/sales*100}),
  },
  inventory_cogs: {
    inputs:{ opening:nonnegative, purchases:nonnegative, closing:nonnegative }, topic:"inventory", formula:"cogs = opening + net purchases − closing",
    run:({opening,purchases,closing})=>({cogs:closing <= opening+purchases ? opening+purchases-closing : NaN}),
  },
  straight_line: {
    inputs:{ cost:positive, residual:nonnegative, life:count }, topic:"depreciation", formula:"annual_depreciation = (cost − residual) ÷ useful life in years",
    run:({cost,residual,life})=>({annual_depreciation:residual<=cost ? (cost-residual)/life : NaN}),
  },
  current_ratio: {
    inputs:{ assets:nonnegative, liabilities:positive }, topic:"ratios", formula:"current_ratio = current assets ÷ current liabilities; working_capital = current assets − current liabilities",
    run:({assets,liabilities})=>({current_ratio:assets/liabilities,working_capital:assets-liabilities}),
  },
  quick_ratio: {
    inputs:{ quick_assets:nonnegative, liabilities:positive }, topic:"ratios", formula:"quick_ratio = quick assets ÷ current liabilities",
    run:({quick_assets,liabilities})=>({quick_ratio:quick_assets/liabilities}),
  },
  break_even: {
    inputs:{ fixed:nonnegative, price:positive, variable:nonnegative }, topic:"break_even", formula:"contribution = price − variable cost; minimum_units = ceil(fixed costs ÷ contribution)",
    run:({fixed,price,variable})=>({contribution:price-variable,minimum_units:price>variable ?
      Math.ceil(Number((fixed/(price-variable)).toPrecision(14))) : NaN}),
  },
  loan_payment: {
    inputs:{ principal:positive, nominal_annual_percent:nonnegative, payments_per_year:count, periods:count }, topic:"loans",
    formula:"r = nominal annual rate / (100 × payments per year); payment = principal × r / (1 − (1 + r)^(-periods))",
    run:({principal,nominal_annual_percent,payments_per_year,periods})=>{
      if (nominal_annual_percent > 1000 || payments_per_year > 365) return {payment:NaN};
      const r = nominal_annual_percent/(100*payments_per_year);
      const payment = r === 0 ? principal/periods : principal*r/(-Math.expm1(-periods*Math.log1p(r)));
      return {payment,total_paid:payment*periods,interest_paid:payment*periods-principal};
    },
  },
  compound_value: {
    inputs:{ principal:nonnegative, periodic_percent:rate, periods:count }, topic:"valuation",
    formula:"future_value = principal × (1 + periodic rate / 100)^periods",
    run:({principal,periodic_percent,periods})=>({future_value:principal*Math.exp(periods*Math.log1p(periodic_percent/100))}),
  },
  net_present_value: {
    inputs:{ cash_flows:flowSeries, periodic_percent:rate }, topic:"valuation",
    formula:"npv = sum(cash_flow[t] / (1 + periodic discount rate / 100)^t), first input at t = 0",
    run:({cash_flows,periodic_percent})=>({npv:sum(cash_flows.map((value,index)=>value/(1+periodic_percent/100)**index))}),
  },
  liquidity_budget: {
    inputs:{ income:nonnegative, essentials:nonnegative, debt:nonnegative, liquid_savings:nonnegative }, topic:"budget",
    formula:"surplus = income − essentials − debt; runway_months = liquid savings ÷ (essentials + debt)",
    run:({income,essentials,debt,liquid_savings})=>({surplus:income-essentials-debt,
      ...(essentials+debt>0 && {runway_months:liquid_savings/(essentials+debt)})}),
  },
  equity: {
    inputs:{ assets:nonnegative, liabilities:nonnegative }, topic:"statements", formula:"equity = assets − liabilities",
    run:({assets,liabilities})=>({equity:assets-liabilities}),
  },
};
export const financeOperations = Object.keys(definitions);
export const financeInputNames = [...new Set(Object.values(definitions).flatMap(item => Object.keys(item.inputs)))];

export function calculateFinance({ operation, inputs, currency }) {
  if (!Object.hasOwn(definitions, operation) || !inputs || typeof inputs !== "object" || Array.isArray(inputs) ||
      typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) throw Error("invalid_finance_inputs");
  const item = definitions[operation];
  if (Object.keys(inputs).length !== Object.keys(item.inputs).length ||
      !Object.entries(item.inputs).every(([key, accept]) => Object.hasOwn(inputs,key) && accept(inputs[key]))) {
    throw Error("invalid_finance_inputs");
  }
  const outputs = item.run(inputs);
  if (!Object.values(outputs).every(money)) throw Error("undefined_finance_result");
  for (const key of Object.keys(outputs)) outputs[key] = Number(outputs[key].toPrecision(14));
  return { operation, inputs, currency, outputs, formula:item.formula, topic:item.topic };
}

const labels = {
  gross_profit:["سود ناخالص","Gross profit"], gross_margin_percent:["حاشیهٔ سود ناخالص","Gross margin"],
  net_margin_percent:["حاشیهٔ سود خالص","Net margin"], cogs:["بهای کالای فروش‌رفته","Cost of goods sold"],
  annual_depreciation:["استهلاک سالانه","Annual depreciation"], current_ratio:["نسبت جاری","Current ratio"],
  working_capital:["سرمایهٔ در گردش","Working capital"], quick_ratio:["نسبت آنی","Quick ratio"],
  contribution:["حاشیهٔ مشارکت هر واحد","Contribution per unit"], minimum_units:["حداقل واحد فروش","Minimum units"],
  payment:["مبلغ هر قسط","Payment per instalment"], total_paid:["مجموع پرداخت","Total payments"],
  interest_paid:["هزینهٔ بهره","Total interest"], future_value:["ارزش آتی","Future value"],
  npv:["ارزش فعلی خالص","Net present value"], surplus:["مازاد ماهانه","Monthly surplus"],
  runway_months:["مدت پوشش هزینه‌ها","Runway"], equity:["حقوق مالکانه","Equity"],
};
export function formatFinanceCalculation(data, lang) {
  const fa = lang === "fa";
  const fmt = new Intl.NumberFormat(lang, { maximumFractionDigits:2 });
  const currency = data.currency === "IRT" ? (fa ? "تومان" : "tomans") :
    data.currency === "IRR" ? (fa ? "ریال" : "rials") : data.currency;
  return Object.entries(data.outputs).map(([key, amount]) => {
    const unit = key.endsWith("_percent") ? (fa ? "٪" : "%") :
      key.endsWith("_ratio") ? (fa ? " برابر" : "×") :
        key === "minimum_units" ? (fa ? " واحد" : " units") : key === "runway_months" ?
          (fa ? " ماه" : " months") : " " + currency;
    return "- **" + labels[key][fa ? 0 : 1] + "** · " + fmt.format(amount) + unit;
  }).join("\n") + (data.operation === "loan_payment" ? (fa ?
    "\n\nفرض محاسبه، اقساط مساوی در پایان دوره با نرخ ثابت است. کارمزد و بیمه در مبلغ قسط لحاظ نشده‌اند." :
    "\n\nAssumes fixed-rate level payments at period end. Fees and insurance are excluded.") : "");
}
