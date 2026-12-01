import {evaluationPrefix,nextEvaluation,finishEvaluation} from "./evaluation.mjs";
import { targets } from "./prediction-core.mjs";
import { lookupIssue } from "./prediction-query.mjs";
import { updatePredictions, predictionLedger } from "./prediction-service.mjs";
const leaseDuration = 120_000;
const dailyTurns = 8;
const repairPlans = {
  domestic_quotes: "verify_market_feed_and_freshness",
  world_gold: "verify_gold_reference_and_freshness",
  cpi_original: "verify_sci_original_transport_and_republication",
};
const nextDay = day => new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10);

function fxSample(sample) {
  const quote = sample?.quotes?.usd;
  return quote?.unit === "IRT" && quote.kind === "indicative" && quote.source === "nerkhara" &&
    Number.isFinite(quote.value) && quote.value > 0 ? quote : null;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const center = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[center] : (sorted[center - 1] + sorted[center]) / 2;
}

export function issueBaseline(samples, day, issuedAt, method = "persistence_v1") {
  const origin = samples.find(sample => sample.day === day);
  const quote = fxSample(origin);
  if (!quote || !(Date.parse(quote.publisher_updated_at) <= Date.parse(origin.sampled_at)) ||
      !(Date.parse(origin.sampled_at) <= Date.parse(issuedAt))) return null;
  const byDay = new Map(samples.filter(row => Date.parse(row.sampled_at) <= Date.parse(issuedAt) && row.day <= day)
    .sort((a, b) => a.day.localeCompare(b.day)).map(row => [row.day, row]));
  const returns = [...byDay].flatMap(([date, row]) => {
    const prev = fxSample(row);
    const next = fxSample(byDay.get(nextDay(date)));
    return prev && next ? [next.value / prev.value - 1] : [];
  });
  const driftWindow = 7;
  const drift = method === "median_drift_7_v1";
  if (!drift && method !== "persistence_v1") return null;
  if (drift && returns.length < driftWindow) return null;
  const point = quote.value * (1 + (drift ? median(returns.slice(-driftWindow)) : 0));
  const residuals = returns.flatMap((change, index) => {
    if (drift && index < driftWindow) return [];
    const predicted = drift ? median(returns.slice(index - driftWindow, index)) : 0;
    return [Math.abs(change - predicted)];
  }).sort((a, b) => a - b);
  const band = residuals.length >= 20 ? residuals[Math.ceil(0.8 * residuals.length) - 1] : null;
  return { series: "usd", unit: "IRT", kind: "indicative_market_forecast", source: "nerkhara", method,
    issued_at: issuedAt, origin_day: day, origin_sampled_at: origin.sampled_at, target_day: nextDay(day), point,
    interval: band === null ? null : { lower: Math.max(0, point - quote.value * band), upper: point + quote.value * band,
      historical_quantile: 0.8, samples: residuals.length, calibrated: false } };
}

export function scoreBaseline(forecast, sample) {
  const actual = fxSample(sample);
  if (!actual || sample.day !== forecast.target_day || !(Date.parse(sample.sampled_at) > Date.parse(forecast.issued_at)) ||
      !(Date.parse(actual.publisher_updated_at) > Date.parse(forecast.origin_sampled_at)) ||
      !(Date.parse(actual.publisher_updated_at) <= Date.parse(sample.sampled_at))) return null;
  const error = forecast.point - actual.value;
  return { sample_at: sample.sampled_at, publisher_updated_at: actual.publisher_updated_at, actual: actual.value, error,
    absolute_error: Math.abs(error), absolute_percentage_error: 100 * Math.abs(error) / actual.value,
    covered: forecast.interval ? actual.value >= forecast.interval.lower && actual.value <= forecast.interval.upper : null };
}

export function validateProfile(profile) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return null;
  const { monthly_income, monthly_essentials, liquid_savings, obligations, target_months, risk } = profile;
  if (![monthly_income, monthly_essentials, liquid_savings, obligations]
    .every(value => Number.isSafeInteger(value) && value >= 0 && value <= 1e15) || monthly_essentials === 0 ||
    !Number.isInteger(target_months) || target_months < 1 || target_months > 60 ||
    !["low", "medium", "high"].includes(risk)) return null;
  return { monthly_income, monthly_essentials, liquid_savings, obligations, target_months, risk, unit: "IRT" };
}

export function profileScenario(profile, annualInflation) {
  if (!profile || !Number.isFinite(annualInflation) || annualInflation < 0 || annualInflation > 1000) return null;
  const available = Math.max(0, profile.liquid_savings - profile.obligations);
  const cashFlow = profile.monthly_income - profile.monthly_essentials;
  const priceFactor = (1 + annualInflation / 100) ** (profile.target_months / 12);
  const monthlyAtHorizon = profile.monthly_essentials * priceFactor;
  const targetBuffer = monthlyAtHorizon * { low: 6, medium: 4, high: 3 }[profile.risk];
  return { assumption_annual_inflation_percent: annualInflation, unit: "IRT", cash_flow_now: cashFlow,
    available_after_obligations: available, essential_months_covered_now: available / profile.monthly_essentials,
    real_value_of_current_liquidity_at_horizon: Math.round(available / priceFactor),
    monthly_essentials_at_horizon: Math.round(monthlyAtHorizon), target_liquidity: Math.round(targetBuffer),
    liquidity_gap: Math.max(0, Math.round(targetBuffer - available)), horizon_months: profile.target_months,
    guidance: cashFlow <= 0 ? "stabilize_cash_flow" : available < targetBuffer ? "build_liquidity" : "review_goal_scenarios" };
}

export async function recordScheduledCheck(storage, target, scheduled, result, now) {
  const slot=new Date(scheduled);
  if (!Number.isFinite(slot.getTime()) || slot.getTime()>now || now-slot.getTime()>86400000 ||
      slot.getUTCHours()%6!==0 || ["usd","usdt","gold-18k"][slot.getUTCMinutes()-10]!==target) return;
  const day=slot.toISOString().slice(0,10);
  const key="observation:"+day;
  const label=slot.getUTCHours()+"-"+target;
  await storage.transaction(async tx=>{
    const row=await tx.get(key)??{day,checks:{}};
    if(Object.hasOwn(row.checks,label)) return;
    row.checks[label]={scheduled_at:slot.toISOString(),observed_at:new Date(now).toISOString(),
      status:result.status,reason:result.reason??null,issue_day:result.day??null};
    await tx.put(key,row);
    const expired=new Date(scheduled-90*86400000).toISOString().slice(0,10);
    const old=await tx.list({prefix:"observation:",limit:1});
    for(const [k] of old) if(k<"observation:"+expired)await tx.delete(k);
  });
}

export class IntelligenceArchive {
  constructor(state) {
    this.storage = state.storage;
    this.predictionJobs = new Map();
  }

  claim({ kind, at, slot }) {
    return this.storage.transaction(async tx => {
      const lease = await tx.get("lease");
      if (lease && at - lease.at < leaseDuration) return { status: "busy" };
      const day = new Date(at).toISOString().slice(0, 10);
      const quota = await tx.get("quota");
      const used = quota?.day === day ? quota.used : 0;
      if (used >= dailyTurns) return { status: "daily_budget_exhausted" };
      if (kind === "research" && (await tx.get("research-day")) === day) return { status: "already_attempted" };
      let task;
      if(kind==="evaluation"){
        if(used>=dailyTurns-2 || !Number.isInteger(slot) || await tx.get(evaluationPrefix+"slot")===slot) return {status:"reserved_or_duplicate"};
        task=nextEvaluation(await tx.get(evaluationPrefix+"cursor"));
        if(!task)return {status:"complete"};
        await tx.put(evaluationPrefix+"slot",slot);
      }
      const ticket = crypto.randomUUID();
      await tx.put({ lease: { ticket, kind, at, ...(task && {task}) }, quota: { day, used: used + 1 },
        ...(kind === "research" ? { "research-day": day } : {}) });
      return { status: "granted", ticket, ...(task && {task}), history: kind === "chat" ? (await tx.get("model-history") ?? []) : [] };
    });
  }

  async storeChatTurn(tx, record, at, id) {
    await tx.put("turn:" + at + ":" + id, record);
    const entries = [...(await tx.list({ prefix:"turn:", reverse:true, limit:61 })).keys()];
    if (entries.length > 60) await tx.delete(entries.slice(60));
    if (["llm", "tool_receipt", "forecast_analysis", "economic_calculation"].includes(record.result.method)) {
      const history = await tx.get("model-history") ?? [];
      await tx.put("model-history", [...history, { question:record.question, answer:record.result.answer }].slice(-4));
    }
  }

  finish({ ticket, record }) {
    return this.storage.transaction(async tx => {
      const lease = await tx.get("lease");
      if (!lease || lease.ticket !== ticket) return { status: "expired" };
      if(record && lease.kind==="evaluation"){
        await finishEvaluation(tx,lease.task,record);
      } else if (record && lease.kind === "chat") {
        await this.storeChatTurn(tx, record, new Date(lease.at).toISOString(), ticket);
      } else if (record) {
        await tx.put("report:" + new Date(lease.at).toISOString() + ":" + ticket, record);
        const entries = [...(await tx.list({ prefix:"report:", reverse:true, limit:61 })).keys()];
        if (entries.length > 60) await tx.delete(entries.slice(60));
      }
      await tx.delete("lease");
      return { status: "stored" };
    });
  }

  updateForecast({ day, samples, now }) {
    return this.storage.transaction(async tx => {
      const rows = await tx.list({ prefix: "forecast:", reverse: true, limit: 45 });
      for (const [key, row] of rows) {
        if (row.outcome || row.target_day > day) continue;
        const sample = samples.find(item => item.day === row.target_day);
        const score = scoreBaseline(row, sample);
        if (score) await tx.put(key, { ...row, outcome: { status: "scored", ...score } });
        else if (row.target_day < day) await tx.put(key, { ...row, outcome: { status: "missing_observation" } });
      }
      const key = `forecast:${day}`;
      const baseline = issueBaseline(samples, day, now);
      if (baseline && !await tx.get(key)) await tx.put(key, baseline);
      const drift = issueBaseline(samples, day, now, "median_drift_7_v1");
      if (drift && !await tx.get(`${key}:drift`)) await tx.put(`${key}:drift`, drift);
      return { status: "updated", issued: Boolean(baseline), candidate_issued: Boolean(drift) };
    });
  }

  updateAlerts({ checked_at: checked, checks }) {
    return this.storage.transaction(async tx => {
      const previous = await tx.get("alerts") ?? { active: {}, transitions: [] };
      if (previous.checked_at >= checked) return previous;
      const active = {};
      const transitions = [];
      const proposals = previous.proposals ?? [];
      for (const [source, problem] of Object.entries(checks)) {
        const prior = previous.active[source];
        if (problem) {
          const since = prior?.since ?? checked;
          active[source] = { since };
          if (Object.hasOwn(repairPlans, source) && Date.parse(checked) - Date.parse(since) >= 2 * 86_400_000 &&
              !proposals.some(item => item.source === source && item.since === since)) {
            proposals.unshift({ id: crypto.randomUUID(), source, since, proposed_at: checked,
              plan: repairPlans[source], status: "pending" });
          }
        }
        if (Boolean(prior) !== problem) transitions.push({ source, status: problem ? "open" : "resolved", at: checked });
      }
      const next = { checked_at: checked, active, transitions: [...transitions, ...previous.transitions].slice(0, 30),
        proposals: proposals.slice(0, 12) };
      await tx.put("alerts", next);
      return next;
    });
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (request.method === "GET") {
      if (path === "/prediction-ledger") {
        const now=Date.now();
        if(!this.cachedBook || now-this.cachedBook.at>30000) {
          const data=await predictionLedger(this.storage);
          this.cachedBook={at:now,data};
        }
        return Response.json({...this.cachedBook.data,as_of:new Date(now).toISOString()});
      }
      const prefixes = { "/turns": "turn:", "/reports": "report:", "/forecasts": "forecast:" };
      if (Object.hasOwn(prefixes, path)) {
        const entries = await this.storage.list({ prefix: prefixes[path], reverse: true, limit: 15 });
        return Response.json([...entries.values()]);
      }
      if (path === "/profile") return Response.json(await this.storage.get("profile") ?? null);
      if (path === "/operations") {
        const day = new Date().toISOString().slice(0, 10);
        const [quota, alerts, reports, observations] = await Promise.all([this.storage.get("quota"), this.storage.get("alerts"),
          this.storage.list({ prefix: "report:", reverse: true, limit: 1 }), this.storage.list({prefix:"observation:",reverse:true,limit:8})]);
        const report = [...reports.values()][0];
        return Response.json({ observations:[...observations.values()], usage: { day, used: quota?.day === day ? quota.used : 0, limit: dailyTurns },
          research: report ? { at: report.date, status: report.result.status } : null, alerts: alerts ?? null });
      }
    }
    if (request.method === "POST") {
      const input = await request.json();
      if(path==="/evaluation-results"){
        if(input.id && !/^FA-\d{3}$/.test(input.id))return Response.json({error:"invalid_case"},{status:400});
        const cursor=(await this.storage.get(evaluationPrefix+"cursor"))??{index:0,step:0};
        const records=input.id ? [...(await this.storage.list({prefix:evaluationPrefix+input.id+":"})).values()] : undefined;
        return Response.json({suite:"fa-v1",completed_cases:cursor.index,next_case:nextEvaluation(cursor)?.id??null,records});
      }
      if (path === "/lookup-prediction") return Response.json(await lookupIssue(this.storage,input));
      if (path === "/update-prediction" || path === "/scheduled-prediction") {
        const target=input?.target;
        if (!targets.includes(target)) return Response.json({error:"unknown_target"},{status:400});
        if (!this.predictionJobs.has(target)) this.predictionJobs.set(target, updatePredictions(this.storage,target)
          .then(response=>response.json()).finally(()=>{this.predictionJobs.delete(target);this.cachedBook=null;}));
        const state=await this.predictionJobs.get(target);
        if(path==="/scheduled-prediction")await recordScheduledCheck(this.storage,target,input.scheduled_at,state,Date.now());
        return Response.json(state);
      }
      if (path === "/save-forecast-turn") {
        if (!["forecast_analysis", "economic_calculation", "deterministic_evidence"].includes(input?.result?.method) || typeof input.question !== "string" ||
            typeof input.result.answer !== "string") return Response.json({ status:"invalid" }, { status:400 });
        const date = new Date().toISOString();
        await this.storage.transaction(tx => this.storeChatTurn(tx, { ...input, date }, date, crypto.randomUUID()));
        return Response.json({ status:"stored" });
      }
      if (path === "/claim") return Response.json(await this.claim(input));
      if (path === "/finish") return Response.json(await this.finish(input));
      if (path === "/update-forecast") return Response.json(await this.updateForecast(input));
      if (path === "/update-alerts") return Response.json(await this.updateAlerts(input));
      if (path === "/operations/proposal") {
        if (!input || typeof input.id !== "string" || !["accepted", "deferred"].includes(input.status)) {
          return Response.json({ error: "invalid_proposal_review" }, { status: 400 });
        }
        const proposal = await this.storage.transaction(async tx => {
          const alerts = await tx.get("alerts");
          const selected = alerts?.proposals?.find(item => item.id === input.id && item.status === "pending");
          if (!selected) return null;
          selected.status = input.status;
          selected.reviewed_at = new Date().toISOString();
          await tx.put("alerts", alerts);
          return selected;
        });
        return proposal ? Response.json(proposal) : Response.json({ error: "proposal_unavailable" }, { status: 409 });
      }
      if (path === "/profile") {
        if (input?.action === "clear") {
          await this.storage.delete("profile");
          return Response.json(null);
        }
        const profile = validateProfile(input);
        if (!profile) return Response.json({ error: "invalid_profile" }, { status: 400 });
        await this.storage.put("profile", profile);
        return Response.json(profile);
      }
      if (path === "/profile/scenario") {
        const profile = await this.storage.get("profile");
        if (!profile) return Response.json({ error: "profile_required" }, { status: 409 });
        const scenario = profileScenario(profile, input?.annual_inflation_percent);
        return scenario ? Response.json(scenario) : Response.json({ error: "invalid_assumption" }, { status: 400 });
      }
      if (path === "/clear-memory") {
        const cleared = await this.storage.transaction(async tx => {
          const lease = await tx.get("lease");
          if (lease && Date.now() - lease.at < leaseDuration) return false;
          await tx.delete("lease");
          await tx.delete(["model-history", ...(await tx.list({ prefix: "turn:" })).keys()]);
          return true;
        });
        return Response.json({ cleared }, { status: cleared ? 200 : 409 });
      }
    }
    return Response.json({ error: "not_found" }, { status: 404 });
  }
}
