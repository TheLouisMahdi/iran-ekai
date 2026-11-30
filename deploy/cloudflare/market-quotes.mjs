import { instruments, initialMarketState, parseDomestic, parseWorldGold, marketView } from "./market-data.mjs";
export { instruments, initialMarketState, parseDomestic, parseWorldGold, marketView } from "./market-data.mjs";
import { download, failureCode } from "./retrieval.mjs";

const nerkharaApi = "https://nerkhara.com/api/v1/latest.json";
const goldApi = "https://api.gold-api.com/price/XAU";
const decoder = new TextDecoder("utf-8", { fatal: true });
const jsonMime = /^application\/json\b/i;
const minute = 60_000;
const dayMs = 86_400_000;
const dayClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
});
const localHour = new Intl.DateTimeFormat("en", { timeZone: "Asia/Tehran", hour: "2-digit", hourCycle: "h23" });

export const tehranDay = now => dayClock.format(now);

export function dailyMarketSample(state, now) {
  if (Number(localHour.format(now)) < 18) return null;
  const day = tehranDay(now);
  if (state.daily_sampled === day) return null;
  const quotes = Object.fromEntries(Object.entries(marketView(state, now).quotes)
    .filter(([, quote]) => !quote.stale && Date.parse(quote.publisher_updated_at) <= now));
  if (!quotes.usd) return null;
  return { day, sampled_at: new Date(now).toISOString(), kind: "scheduled_indicative_sample", quotes };
}

export async function collectMarketSource(url, parse) {
  const payload = await download(url, 200_000, 8_000, jsonMime);
  return parse(JSON.parse(decoder.decode(payload)), Date.now());
}

export class MarketQuoteArchive {
  constructor(ctx) {
    this.storage = ctx.storage;
    this.running = null;
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (request.method === "GET" && path === "/state") {
      return Response.json(marketView(await this.storage.get("state") ?? initialMarketState));
    }
    if (request.method === "GET" && path === "/history") {
      const days = await this.storage.list({ prefix: "daily:", reverse: true, limit: 31 });
      return Response.json([...days.values()].reverse());
    }
    if (request.method !== "POST" || path !== "/collect") return new Response(null, { status: 404 });
    const slot = Number(request.headers.get("x-scheduled-at"));
    if (!Number.isSafeInteger(slot) || slot <= 0) return new Response(null, { status: 400 });
    if (!this.running) this.running = this.refresh(slot).finally(() => { this.running = null; });
    return Response.json(await this.running);
  }

  async refresh(slot) {
    const previous = await this.storage.get("state") ?? initialMarketState;
    if (previous.slot >= slot) return previous.providers;
    const quotes = { ...previous.quotes };
    const providers = { ...previous.providers };
    const jobs = [["gold-api.com", goldApi, parseWorldGold]];
    if (slot - (providers.nerkhara?.slot ?? 0) >= 10 * minute) {
      jobs.push(["nerkhara", nerkharaApi, parseDomestic]);
    }
    const results = await Promise.allSettled(jobs.map(([, url, parse]) => collectMarketSource(url, parse)));
    for (let i = 0; i < jobs.length; i++) {
      const [provider] = jobs[i];
      const result = results[i];
      const checked_at = new Date().toISOString();
      if (result.status === "fulfilled") {
        let accepted = 0;
        for (const [id, candidate] of Object.entries(result.value)) {
          const stored = quotes[id];
          if (!stored || candidate.publisher_updated_at >= stored.publisher_updated_at) {
            quotes[id] = candidate;
            accepted += 1;
          }
        }
        providers[provider] = { slot, checked_at, status: accepted ? "available" : "unavailable", accepted };
      } else {
        providers[provider] = { slot, checked_at, status: "unavailable", reason: failureCode(result.reason) };
      }
    }
    const state = { slot, quotes, providers, daily_sampled: previous.daily_sampled ?? null };
    const now = Date.now();
    const sample = dailyMarketSample(state, now);
    if (sample) {
      // Write the immutable sample before advancing the state marker. Retry can resume either write.
      const key = "daily:" + sample.day;
      if (!(await this.storage.get(key))) await this.storage.put(key, sample);
      state.daily_sampled = sample.day;
      const expired = await this.storage.list({ prefix: "daily:", end: "daily:" + tehranDay(now - 365 * dayMs), limit: 20 });
      if (expired.size) await this.storage.delete([...expired.keys()]);
    }
    await this.storage.put("state", state);
    return providers;
  }
}
