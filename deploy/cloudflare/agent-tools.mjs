import { iranTaxReference, iranTaxTopics } from "./iran-tax.mjs";
import { equityContext, equityWindows } from "./equity-market.mjs";
import { financeEvidence, financeTopics, financialReferences } from "./finance-knowledge.mjs";
import { calculateFinance, financeInputNames, financeOperations } from "./finance-calculations.mjs";
import { indicativeTether } from "./prediction-context.mjs";
import { selectPrediction, compactPrediction } from "./prediction-service.mjs";
import { conditionalPurchasingPower } from "./prediction-core.mjs";
import events from "../../data/phase02/iran-events.json" with { type: "json" };
import snapshot from "./snapshot.json" with { type: "json" };
import brent from "./brent-monthly.json" with { type: "json" };
import { instruments } from "./market-quotes.mjs";
import { marketSources } from "./assistant.mjs";
import { searchNews, readDomesticArticle } from "./research-search.mjs";
import { failureCode } from "./retrieval.mjs";
import { months } from "./persian.mjs";

function tool(name, description, properties, run) {
  return { definition: { type: "function", function: { name, description,
    parameters: { type: "object", properties, required: Object.keys(properties), additionalProperties: false } } }, run };
}

const series = { type: "string", enum: Object.keys(instruments) };
const day = { type: "string", description: "Gregorian calendar YYYY-MM-DD, Tehran date for markets" };
const month = { type: "string", description: "Gregorian YYYY-MM month, for the Brent archive" };
const num = { type: "number" };
const calculation = { type: "string", enum: ["add", "subtract", "multiply", "divide", "percent_change",
  "real_value", "rial_to_toman", "toman_to_rial"] };
const formulas = { add: "a + b", subtract: "a - b", multiply: "a × b", divide: "a / b",
  percent_change: "(b / a - 1) × 100", real_value: "a / (1 + b / 100)", rial_to_toman: "a / 10", toman_to_rial: "a × 10" };

export function calculate(operation, a, b) {
  if (![a, b].every(value => Number.isFinite(value) && Math.abs(value) <= 1e15)) throw new Error("invalid_number");
  const operations = { add: () => a + b, subtract: () => a - b, multiply: () => a * b, divide: () => a / b,
    percent_change: () => (b / a - 1) * 100, real_value: () => b > -100 ? a / (1 + b / 100) : NaN,
    rial_to_toman: () => a / 10, toman_to_rial: () => a * 10 };
  if (!Object.hasOwn(operations, operation)) throw new Error("unknown_operation");
  const value = operations[operation]();
  if (!Number.isFinite(value) || Math.abs(value) > 1e15) throw new Error("invalid_result");
  return Number(value.toPrecision(13));
}

function date(value) {
  const stamp = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== value) throw new Error("invalid_day");
  return stamp;
}

const result = (data, evidence = []) => ({ data, evidence });
const marketEvidence = quote => ({ ...marketSources[quote.source], kind: quote.kind, published_at: quote.publisher_updated_at,
  retrieved_at: quote.captured_at });
const withCpiMonth = row => row && { ...row, period_label_fa: `${months[Number(row.period.slice(-2)) - 1]} ${row.period.slice(0, 4)}` };
const brentEvidence = { url: brent.source_url, name: `${brent.producer} via ${brent.distributor}`, kind: "latest_only_archive",
  retrieved_at: brent.retrieved_at, payload_sha256: brent.payload_sha256 };

function brentWindow(from, to) {
  const ordinal = value => {
    if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error("invalid_month");
    return Number(value.slice(0, 4)) * 12 + Number(value.slice(5));
  };
  const count = ordinal(to) - ordinal(from) + 1;
  if (count < 1 || count > 12) throw new Error("invalid_month_range");
  const periods = brent.periods.filter(row => row.month >= from && row.month <= to);
  const average = periods.length === count
    ? Number((periods.reduce((sum, row) => sum + Number(row.average), 0) / count).toFixed(2)) : null;
  return { from, to, periods, equal_month_weighted_average: average, complete: periods.length === count };
}

export const mechanisms = {
  cbi_remittance: {mechanism:"The CBI table reports the remittance rate based on the previous working day in the exchange centre remittance hall.",
    alternative:"Composition and timing of the trades can shift the published rate even with unchanged intervention policy.",
    test:"Align the trading day, market and unit. Check intervention announcements and volumes before attributing a change to central bank action.",
    url:"https://www.cbi.ir/ExRates/rates_fa.aspx", name:"Central Bank of Iran · remittance exchange rates"},
  exchange_rate: { mechanism: "Depreciation can raise local-currency import costs. Pass-through depends on currency regime, pricing, lags and policy.",
    alternative: "Monetary expansion or a common supply shock can move both inflation and exchange rates.",
    test: "Compare import exposure and CPI categories across comparable time windows and plausible controls.",
    url: "https://www.bis.org/publ/work583.htm", name: "BIS Working Paper 583" },
  real_purchasing_power: { mechanism: "Deflate nominal purchasing power by the ratio of price indexes on a comparable basis.",
    alternative: "An owner's spending basket can diverge from the aggregate CPI basket.",
    test: "Compare owner-relevant categories with the national basket and use matching periods.",
    url: "https://www.imf.org/en/Data/Statistics/cpi-manual", name: "Consumer Price Index Manual" },
};

export function createTools(sources, now, evidence = []) {
  const tools = {
    calculator: tool("calculator", "Compute arithmetic or purchasing power. percent_change uses a=old, b=new. real_value uses b=inflation percent. Set b=0 for rial/toman conversion.",
      { operation: calculation, a: num, b: num }, async ({ operation, a, b }) => {
        const value = calculate(operation, a, b);
        return result({ operation, a, b, formula: formulas[operation], value });
      }),
    finance_reference: tool("finance_reference",
      "Look up bilingual, cited accounting and personal finance notes. Use auto and a short topic phrase without personal identifiers, or specify a topic. Educational material and IFRS are not current Iranian tax authority.",
      { topic:{type:"string",enum:["auto", ...financeTopics]}, query:{type:"string"}, lang:{type:"string",enum:["fa","en"]} },
      async args => financialReferences(args)),
    finance_calculation: tool("finance_calculation",
      "Exact finance calculation from supplied inputs in one currency. Operations and input keys: gross_margin(sales,cogs); net_margin(sales,net_income); inventory_cogs(opening,purchases,closing); straight_line(cost,residual,life in years); current_ratio(assets,liabilities); quick_ratio(quick_assets,liabilities); break_even(fixed,price,variable per unit); loan_payment(principal,nominal_annual_percent,payments_per_year,periods); compound_value(principal,periodic_percent,periods); net_present_value(cash_flows from t=0,periodic_percent); liquidity_budget(monthly income,essentials,debt,liquid_savings); equity(assets,liabilities). Ask for missing or ambiguous inputs and never guess the currency or timing. IRT is toman and IRR is rial.",
      { operation:{type:"string",enum:financeOperations}, currency:{type:"string"},
        inputs:{type:"object",additionalProperties:false,properties:Object.fromEntries(financeInputNames.map(name =>
          [name,name==="cash_flows" ? {type:"array",items:num} : num]))} },
      async args => {
        const calculation = calculateFinance(args);
        return result(calculation, financeEvidence([calculation.topic]));
      }),
    iran_tax_reference: tool("iran_tax_reference",
      "Read the reviewed Iranian legal record for general VAT, Article 101 exemption or VAT on immovable property. Use a Solar Hijri year or zero for the current Iranian year. Do not apply a tax result to the user without classifying the transaction or taxpayer.",
      { topic:{type:"string",enum:iranTaxTopics}, year:{type:"integer"}, lang:{type:"string",enum:["fa","en"]} },
      async args => iranTaxReference(args,now)),
    equity_context: tool("equity_context",
      "Compare the dated Tehran index close and indicative USD/toman average using matched dates. The change adjusted by USD is descriptive. It does not estimate a causal coefficient or a single stock.",
      { days:{type:"integer",enum:equityWindows} }, async args => equityContext(args,now,sources)),
    market_quote: tool("market_quote", "Read one current market estimate with its source, clock, unit and freshness.",
      { series }, async ({ series: id }) => {
        if (!Object.hasOwn(instruments, id)) throw new Error("unknown_instrument");
        const quote = (await sources.market()).quotes[id];
        return quote ? result({ series: id, ...quote }, [marketEvidence(quote)]) : result({ status: "missing" });
      }),
    inflation: tool("inflation", "Read Iranian official SCI CPI, separate attributed Mehr republication, and last direct check status.", {}, async () => {
      const { latest, republication, last_attempt: attempt } = await sources.official();
      return result({ latest: withCpiMonth(latest), republication: withCpiMonth(republication), direct_check: attempt?.status ?? null },
        [latest, republication].filter(row => row?.source_url).map(row => ({ url: row.source_url,
          name: row.source ?? "Statistical Center of Iran", kind: row.verification,
          published_at: row.publication_date ?? row.publisher_published_at, retrieved_at: row.retrieved_at,
          payload_sha256: row.payload_sha256 })));
    }),
    comparative_inflation: tool("comparative_inflation", "World Bank annual Iranian inflation observations, latest revision only. Use for comparison.", {}, async () =>
      result(snapshot, [{ url: snapshot.citation_url, name: snapshot.publisher, kind: "comparative_archive",
        retrieved_at: snapshot.retrieved_at, payload_sha256: snapshot.payload_sha256 }])),
    market_history: tool("market_history", "Read up to seven exact days of indicative market sample history or compare historical values. Missing days remain missing.",
      { series, from: day, to: day }, async ({ series: id, from, to }) => {
        if (!Object.hasOwn(instruments, id) || date(to) < date(from) || date(to) - date(from) > 6 * 86_400_000) {
          throw new Error("invalid_history_range");
        }
        const history = await sources.history();
        const samples = (history ?? []).filter(row => row.day >= from && row.day <= to && row.quotes[id])
          .map(row => ({ day: row.day, sampled_at: row.sampled_at, ...row.quotes[id] }));
        return result({ series: id, from, to, samples, complete: samples.length === 1 + (date(to) - date(from)) / 86_400_000 },
          samples.length ? [marketEvidence(samples.at(-1))] : []);
      }),
    brent_history: tool("brent_history", "Read one to twelve months of the attributed Europe Brent spot-price archive. Vintage is latest only.",
      { from: month, to: month }, async ({ from, to }) => result({ ...brentWindow(from, to), series: brent.series,
        unit: brent.unit, availability_status: brent.availability_status }, [brentEvidence])),
    compare_brent_windows: tool("compare_brent_windows", "Compare two historical Brent windows of up to twelve months each. Descriptive change only. No causal or vintage replay claim.",
      { earlier_from: month, earlier_to: month, later_from: month, later_to: month }, async args => {
        const earlier = brentWindow(args.earlier_from, args.earlier_to);
        const later = brentWindow(args.later_from, args.later_to);
        if (earlier.to >= later.from) throw new Error("overlapping_windows");
        const before = earlier.equal_month_weighted_average;
        const after = later.equal_month_weighted_average;
        return result({ earlier, later, unit: brent.unit, interpretation: "descriptive_latest_only",
          percent_change: before === null || after === null ? null : calculate("percent_change", before, after) }, [brentEvidence]);
      }),
    event_archive: tool("event_archive", "Read attributed historical event records by category, with separate clocks and contrary evidence.",
      { category: { type: "string", enum: ["all", ...new Set(events.map(event => event.category))] } },
      async ({ category }) => {
        const rows = events.filter(event => category === "all" || event.category === category).slice(0, 3);
        return result(rows, rows.flatMap(row => [...row.supporting, ...row.contradictory].map(source => ({
          url: source.url, name: source.publisher, kind: row.verification,
          published_at: row.announced_date ?? row.announced_at, retrieved_at: source.observed_at,
        }))));
      }),
    knowledge: tool("knowledge", "Investigate documented economic mechanisms and competing explanations.",
      { topic: { type: "string", enum: Object.keys(mechanisms) } }, async ({ topic }) => {
        if (!Object.hasOwn(mechanisms, topic)) throw new Error("unknown_topic");
        const { name, url, ...mechanism } = mechanisms[topic];
        return result(mechanism, [{ name, url, kind: "economic_mechanism" }]);
      }),
  };
  if (sources.search) {
    tools.read_domestic_article = tool("read_domestic_article","Read an excerpt from the original Mehr or IRNA article discovered in this turn. Supply the exact evidence ID.",
      {evidence_id:{type:"string"}},async ({evidence_id})=>readDomesticArticle(evidence.find(item=>item.id===evidence_id),sources.download));
    tools.search_news = tool("search_news", "Search public economic keywords. Search Mehr and IRNA in Persian for Iranian coverage. GDELT uses English translated indexing. Results are leads.",
      { query: { type: "string" }, source: { type: "string", enum: ["mehr", "irna", "gdelt"] } },
      args => searchNews(args, now, sources.download));
    tools.search_domestic = tool("search_domestic", "Search Mehr and IRNA at the same time using one short public Persian economic keyword query. Returns dated publisher leads and provider errors.",
      { query: { type: "string" } }, async ({ query }) => {
        const publishers = ["mehr", "irna"];
        const runs = await Promise.allSettled(publishers.map(source => searchNews({ query, source }, now, sources.download)));
        const providers = runs.map((run, index) => run.status === "fulfilled" ? run.value.data
          : { source: publishers[index], error: failureCode(run.reason) });
        return result({ providers }, runs.flatMap(run => run.status === "fulfilled" ? run.value.evidence.slice(0, 2) : []));
      });
  }
  if (sources.prediction || sources.predictions) {
    tools.suspended_usdt_reference = tool("suspended_usdt_reference","Indicative local USDT valuation using synchronized USD/toman and international USDT/USD. Does not indicate trading permission or executable prices.",{},async ()=>{
      const row=await indicativeTether(await sources.market());
      return result(row,row.status==="indicative_only"?[marketSources.nerkhara,{name:"Coinbase Exchange USDT/USD",url:"https://api.exchange.coinbase.com/products/USDT-USD/ticker",published_at:row.international_time}]:[]);
    });
    tools.quantitative_forecast = tool("quantitative_forecast","Look up an issued numerical UTC daily indicative forecast, its exact unit, origin and empirical coverage. No intraday execution forecasts.",
      {target:{type:"string",enum:["usd","usdt","gold-18k"]},horizon_days:{type:"integer"}},async ({target,horizon_days})=>{
        const row=sources.prediction ? compactPrediction(await sources.prediction(target,horizon_days)) : selectPrediction(await sources.predictions(),target,horizon_days);
        return result(row,row.evidence?[{name:"NerkhAra · "+row.id,url:row.evidence.url,kind:"experimental_forecast",retrieved_at:row.evidence.retrieved_at}]:[]);
      });
    tools.inflation_scenario = tool("inflation_scenario","Conditional purchasing power at user-specified inflation rates for 3, 6, 12 or 24 months. Rates are assumptions.",
      {principal:num,annual_rates:{type:"array",items:num},years:num},async ({principal,annual_rates,years})=>result(conditionalPurchasingPower(principal,annual_rates,years)));
  }
  if (sources.forecasts) {
    tools.forecast_lab = tool("forecast_lab", "Read the stored prospective USD/IRT baseline forecasts and scored error. Respect method and missing calibration.",
      {}, async () => result(await sources.forecasts(), [{ ...marketSources.nerkhara, kind: "prospective_baseline_inputs" }]));
  }
  return tools;
}
