import { runAgent, workersInference } from "./agent.mjs";
import { answerQuestion, parseQuestion } from "./assistant.mjs";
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
  return Array.isArray(history) && history.length <= 1 && history.every(row =>
    typeof row?.question === "string" && row.question.length <= 320 &&
    typeof row.answer === "string" && row.answer.length <= 500);
}

export default {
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

    const sources = { market, official: async () => ({ latest: official }), history: async () => [] };
    let result;
    let exhausted = false;
    try {
      const model = workersInference(env.AI);
      const budget = env.GUEST_BUDGET.getByName("public-inference");
      const inference = { model: model.model, async complete(messages, tools) {
        const claim = await budget.fetch("https://budget.invalid/claim", { method: "POST" });
        if (!claim.ok) {
          exhausted = claim.status === 429;
          throw Error("budget_unavailable");
        }
        return model.complete(messages, tools);
      } };
      result = await runAgent({ inference, sources, ...question, history });
    } catch {
      result = await answerQuestion(question, sources);
      result.fallback_reason = exhausted ? "daily_budget_exhausted" : "inference_unavailable";
    }
    const { answer, citations, method, status, context, fallback_reason } = result;
    return json({ answer, citations, method, status, context, fallback_reason,
      calculation_verified: result.trace?.some(step => step.name === "calculator" && step.status === "ok") });
  },
};
