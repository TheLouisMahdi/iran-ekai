import { iranTaxAnswer } from "./iran-tax.mjs";
import { equityAnswer } from "./equity-market.mjs";
import { preciseFinanceAnswer } from "./finance-chat.mjs";
import { historicalValueAnswer } from "./historical-value.mjs";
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

export default {
  async scheduled(_event, env) {
    await Promise.all(targets.map(target => forecastArchive(env, "/update-prediction", { target })));
  },
  async fetch(request, env) {
    const headers = {
      "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", Vary: "Origin",
    };
    const json = (data, status = 200) => Response.json(data, { status, headers });
    if (new URL(request.url).pathname !== "/api/chat") return json({ error: "not_found" }, 404);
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

    const sources = { market, official: async () => ({ latest: official }), history: async () => [],
      prediction: (target, horizon, threshold) => currentPrediction((path, input) => forecastArchive(env, path, input), target, horizon, threshold) };
    const direct = iranTaxAnswer(question.question, question.lang) ?? preciseFinanceAnswer(question.question, question.lang) ?? await historicalValueAnswer(question.question, question.lang, sources) ?? await forecastAnswer(question.question, question.lang, sources, history, question.context, payload.forecast_context) ??
      await equityAnswer(question.question, question.lang, new Date(), sources);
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
        }, 15_000);
      });
      result = await Promise.race([runAgent({ inference, sources, ...question, history }), deadline]);
    } catch {
      result = await answerQuestion(question, sources);
      result.fallback_reason = exhausted ? "daily_budget_exhausted" : "inference_unavailable";
    } finally {
      clearTimeout(timeout);
    }
    const { answer, citations, method, status, context, fallback_reason } = result;
    return json({ answer, citations, method, status, context, forecast_context, fallback_reason,
      calculation_verified: result.trace?.some(step => step.name === "calculator" && step.status === "ok") });
  },
};
