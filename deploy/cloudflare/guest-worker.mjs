import { historicalValueAnswer } from "./historical-value.mjs";
import { powerAnswer } from "./power-chat.mjs";
import { identify, modelResult, renderModel } from "./economic-models.mjs";
import { foodAnswer } from "./food-chat.mjs";
import { sectorAnswer } from "./sectors.mjs";
import { failureCode } from "./retrieval.mjs";
export { PublicEconomy } from "./public-archive.mjs";
export { MarketQuoteArchive } from "./market-quotes.mjs";
export { OfficialCpiArchive } from "./official-cpi.mjs";
import { usdDriversAnswer } from "./usd-drivers.mjs";
import { currentPrediction, forecastAnswer, conversationTopic } from "./forecast-chat.mjs";
import { targets } from "./prediction-core.mjs";
import { lookupIssue } from "./prediction-query.mjs";
import { updatePredictions } from "./prediction-service.mjs";
import { runAgent, workersInference } from "./agent.mjs";
import { answerQuestion, parseQuestion, isTradingStatusQuestion } from "./assistant.mjs";
import { collectMarketSource } from "./market-quotes.mjs";
import { marketView, parseDomestic, parseWorldGold } from "./market-data.mjs";
import { readJson } from "./request-json.mjs";
import official from "./official-seed.json" with { type: "json" };

const origin = "https://thelouismahdi.github.io";
const feeds = [
  ["nerkhara", "https://nerkhara.com/api/v1/latest.json", parseDomestic, 600],
  ["gold-api.com", "https://api.gold-api.com/price/XAU", parseWorldGold, 60],
];

// Only a UTC day and an aggregate inference-call count ever enter this namespace.
export class GuestBudget {
  constructor(ctx) { this.storage = ctx.storage; }

  async fetch() {
    const day = new Date().toISOString().slice(0, 10);
    const granted = await this.storage.transaction(async tx => {
      const row = await tx.get("usage");
      const used = row?.day === day ? row.used : 0;
      if (used >= 40) return false;
      await tx.put("usage", { day, used: used + 1 });
      return true;
    });
    return new Response(null, { status: granted ? 204 : 429 });
  }
}

// This namespace contains public-price forecasts and scores only.
export class GuestForecast {
  constructor(ctx) {
    this.storage = ctx.storage;
    this.jobs = new Map();
  }

  async fetch(request) {
    const input = await request.json();
    const path = new URL(request.url).pathname;
    if (path === "/lookup-prediction") return Response.json(await lookupIssue(this.storage, input));
    if (path !== "/update-prediction" || !targets.includes(input.target)) return new Response(null, { status:404 });
    if (!this.jobs.has(input.target)) this.jobs.set(input.target, updatePredictions(this.storage, input.target)
      .then(result => result.json()).finally(() => this.jobs.delete(input.target)));
    return Response.json(await this.jobs.get(input.target));
  }
}

async function forecastArchive(env, path, payload) {
  const stub = env.GUEST_FORECAST?.getByName("public-forecasts");
  if (!stub) throw Error("archive_unavailable");
  const response = await stub.fetch("https://forecast.invalid" + path, {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload),
  });
  if (!response.ok) throw Error("archive_unavailable");
  return response.json();
}

async function market() {
  const rows = await Promise.all(feeds.map(async ([name, url, parse, seconds]) => {
    try {
      const cache = caches.default;
      const key = new Request("https://iran-ekai-public-assistant.poimu80.workers.dev/_feed/" + name);
      const cached = await cache.match(key);
      if (cached) return [name, await cached.json()];
      const quotes = await collectMarketSource(url, parse);
      await cache.put(key, Response.json(quotes, { headers: { "Cache-Control": "public, max-age=" + seconds } }));
      return [name, quotes];
    } catch {
      return [name, null];
    }
  }));
  return marketView({
    quotes: Object.assign({}, ...rows.map(([, quotes]) => quotes)),
    providers: Object.fromEntries(rows.map(([name, quotes]) => [name, { status: quotes ? "available" : "unavailable" }])),
  });
}

function validHistory(history) {
  return Array.isArray(history) && history.length <= 3 && history.every(row =>
    typeof row?.question === "string" && row.question.length <= 320 &&
    typeof row.answer === "string" && row.answer.length <= 500);
}

const publicRoutes={
  "/api/economy":["PUBLIC_ECONOMY","/snapshot"],
  "/markets.json":["PUBLIC_MARKETS","/state"],
  "/market-history.json":["PUBLIC_MARKETS","/history"],
  "/official-cpi.json":["PUBLIC_CPI","/state"],
};
async function archive(env,key,path,slot) {
  const stub=env[key]?.getByName("public-v1");
  if (!stub) throw Error("public_archive_unavailable");
  const response=await stub.fetch("https://public.invalid"+path,slot ?
    {method:"POST",headers:{"x-scheduled-at":String(slot)}} : undefined);
  if (!response.ok) throw Error("archive_read_failed");
  return response.json();
}
async function collectDue(env,slot) {
  const due=await archive(env,"PUBLIC_ECONOMY","/tick",slot);
  await Promise.all(due.map(task=>archive(env,"PUBLIC_ECONOMY","/"+task,slot)));
}
export default {
  async scheduled(event, env) {
    const slot=event.scheduledTime;
    const date=new Date(slot), minute=date.getUTCMinutes(), hour=date.getUTCHours();
    const jobs=[archive(env,"PUBLIC_MARKETS","/collect",slot),collectDue(env,slot)];
    if (minute===17 && hour%6===0) jobs.push(archive(env,"PUBLIC_CPI","/collect",slot));
    else if (minute%5===0) jobs.push(archive(env,"PUBLIC_CPI","/state").then(state=>
      state.last_attempt ? null : archive(env,"PUBLIC_CPI","/collect",slot)));
    if (minute===20 && hour%8===1) jobs.push(...targets.map(target => forecastArchive(env, "/update-prediction", { target })));
    const results=await Promise.allSettled(jobs);
    if (results.some(r=>r.status==="rejected")) throw Error("public_collection_incomplete");
  },
  async fetch(request, env, ctx) {
    const headers = {
      "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", Vary: "Origin",
    };
    const json = (data, status = 200) => Response.json(data, { status, headers });
    const pathname=new URL(request.url).pathname;
    if (Object.hasOwn(publicRoutes,pathname) && request.method==="GET") {
      headers["Access-Control-Allow-Origin"]="*";
      try {
        const data=await archive(env,...publicRoutes[pathname]);
        // On a new namespace, prime once while Cron configuration propagates.
        // Slots and due times are server-controlled. A read cannot force a refresh.
        const slot=Math.floor(Date.now()/60000)*60000;
        const cold=pathname==="/api/economy" && Object.values(data.checks??{}).some(c=>c.status==="baseline");
        if (cold) ctx?.waitUntil(collectDue(env,slot));
        if (pathname==="/markets.json" && !data.providers?.nerkhara)
          ctx?.waitUntil(archive(env,"PUBLIC_MARKETS","/collect",slot));
        if (pathname==="/official-cpi.json" && !data.last_attempt)
          ctx?.waitUntil(archive(env,"PUBLIC_CPI","/collect",slot));
        headers["Cache-Control"]=cold?"no-store":pathname==="/markets.json"?"public, max-age=30":"public, max-age=300";
        return json(data);
      } catch(error) { return json({error:failureCode(error)},503); }
    }
    if (pathname !== "/api/chat") return json({ error: "not_found" }, 404);
    if (request.headers.get("Origin") !== origin) return json({ error: "origin_denied" }, 403);
    headers["Access-Control-Allow-Origin"] = origin;
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      ...headers, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type, X-Ekai-Chat",
      "Access-Control-Max-Age": "600",
    } });
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? "") ||
        request.headers.get("X-Ekai-Chat") !== "1") return json({ error: "json_required" }, 415);
    const limited = await env.GUEST_RATE.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
    if (!limited.success) {
      headers["Retry-After"] = "60";
      return json({ error: "rate_limited" }, 429);
    }
    const payload = await readJson(request);
    const question = parseQuestion(payload);
    const history = payload?.history ?? [];
    if (!question || !validHistory(history)) return json({ error: "invalid_question" }, 400);

    const economy=await archive(env,...publicRoutes["/api/economy"]).catch(()=>undefined);
    const sources = { market:async()=>{
        const saved=await archive(env,...publicRoutes["/markets.json"]).catch(()=>null);
        return saved && Object.keys(saved.quotes).length?saved:market();
      }, food:economy?.food, economy,
      official:()=>archive(env,...publicRoutes["/official-cpi.json"]).catch(()=>({latest:official})),
      history:()=>archive(env,...publicRoutes["/market-history.json"]).catch(()=>[]),
      prediction: (target, horizon, threshold) => currentPrediction((path, input) => forecastArchive(env, path, input), target, horizon, threshold) };
    const selected=identify(question.question);
    const direct = selected ? null : await powerAnswer(question.question,question.lang,sources) ??
      sectorAnswer(question.question,question.lang,economy) ??
      foodAnswer(question.question, question.lang,economy?.food) ??
      await historicalValueAnswer(question.question, question.lang, sources) ??
      await usdDriversAnswer(question.question, question.lang) ??
      await forecastAnswer(question.question, question.lang, sources, history, question.context, payload.forecast_context);
    const forecast_context = conversationTopic(question.question, history, question.context, payload.forecast_context);
    if (direct) return json({ ...direct, forecast_context });
    if (isTradingStatusQuestion(question)) return json({ ...await answerQuestion(question, sources), forecast_context });
    let result;
    let exhausted = false;
    let timeout;
    let timedOut = false;
    try {
      const model = workersInference(env.AI);
      const budget = env.GUEST_BUDGET.getByName("public-inference");
      const inference = { model: model.model, async complete(messages, tools) {
        const claim = await budget.fetch("https://budget.invalid/claim", { method: "POST" });
        if (!claim.ok) {
          exhausted = claim.status === 429;
          throw Error("budget_unavailable");
        }
        if (timedOut) throw Error("inference_timed_out");
        return model.complete(messages, tools);
      } };
      const deadline = new Promise((_, reject) => {
        timeout = setTimeout(() => {
          timedOut = true;
          reject(Error("inference_timed_out"));
        }, selected ? 32_000 : 15_000);
      });
      result = await Promise.race([runAgent({ inference, sources, ...question, history }), deadline]);
    } catch (error) {
      result = selected ? renderModel(modelResult(selected,question.question),question.lang) : await answerQuestion(question, sources);
      result.fallback_reason = exhausted ? "daily_budget_exhausted" : timedOut ? "inference_timed_out" :
        ["no_inference_answer","unsupported_numeric_claim","invalid_evidence_references"].includes(error?.message) ?
          error.message : "inference_unavailable";
    } finally {
      clearTimeout(timeout);
    }
    const { answer, citations, method, status, context, fallback_reason } = result;
    return json({ answer, citations, method, status, context, forecast_context, fallback_reason,
      economic_model:result.economic_model??selected??undefined,
      calculation_verified:result.calculation_verified??result.trace?.some(step => step.name === "calculator" && step.status === "ok") });
  },
};
