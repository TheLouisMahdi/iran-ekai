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

export const instruments = {
  usd: ["US dollar", "دلار آمریکا", "currency"],
  eur: ["Euro", "یورو", "currency"],
  aed: ["UAE dirham", "درهم امارات", "currency"],
  gbp: ["British pound", "پوند بریتانیا", "currency"],
  try: ["Turkish lira", "لیر ترکیه", "currency"],
  cny: ["Chinese yuan", "یوان چین", "currency"],
  usdt: ["Tether", "تتر", "currency"],
  "gold-18k": ["18K gold · gram", "گرم طلای ۱۸ عیار", "gold"],
  "gold-24k": ["24K gold · gram", "گرم طلای ۲۴ عیار", "gold"],
  "gold-mesghal": ["Melted gold · mesghal", "مثقال طلای آب‌شده", "gold"],
  "coin-emami": ["Emami coin", "سکه امامی", "coin"],
  "coin-bahar-azadi": ["Bahar Azadi coin", "سکه بهار آزادی", "coin"],
  "coin-half": ["Half coin", "نیم‌سکه", "coin"],
  "coin-quarter": ["Quarter coin", "ربع‌سکه", "coin"],
  xau: ["World gold · troy ounce", "اونس تروا طلای جهانی", "metal"],
};
const localMethods = new Set(["average", "derived", "lead", "volume-weighted"]);
export const initialMarketState = { quotes: {}, providers: {} };

function publisherClock(value, zoneImplied = false) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z?$/.test(value) ||
      (!zoneImplied && !value.endsWith("Z"))) throw new Error("invalid_market_timestamp");
  const stamp = Date.parse(value.endsWith("Z") ? value : value + "Z");
  if (!Number.isFinite(stamp)) throw new Error("invalid_market_timestamp");
  return stamp;
}

function observedPrice(value, maximum) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= maximum;
}

export function parseDomestic(data, captured) {
  if (data?.api !== "nerkhara/v1" || data.documentation !== "https://nerkhara.com/en/api/" ||
      !Array.isArray(data.items) || data.items.length > 150 || typeof data.stale !== "boolean") {
    throw new Error("invalid_domestic_quote_feed");
  }
  const generated = publisherClock(data.generated_utc, true);
  if (generated > captured) throw new Error("future_domestic_quote_feed");
  const result = {};
  const seen = new Set();
  for (const entry of data.items) {
    const id = entry?.id;
    if (!Object.hasOwn(instruments, id) || id === "xau") continue;
    if (seen.has(id)) throw new Error("duplicate_domestic_quote");
    seen.add(id);
    if (entry.family !== instruments[id][2] || entry.unit !== "IRT" ||
        typeof entry.stale !== "boolean" || !localMethods.has(entry.method) ||
        !observedPrice(entry.price, 1e12)) continue;
    let updated;
    try {
      updated = publisherClock(entry.updated_utc, true);
    } catch {
      continue;
    }
    if (updated > generated) continue;
    result[id] = {
      value: entry.price, unit: "IRT", source: "nerkhara", method: entry.method,
      publisher_updated_at: new Date(updated).toISOString(), provider_stale: data.stale || entry.stale,
      captured_at: new Date(captured).toISOString(),
      kind: "indicative", trading_status: "unknown",
    };
  }
  if (!Object.keys(result).length) throw new Error("no_valid_domestic_quotes");
  return result;
}

export function parseWorldGold(data, captured) {
  if (data?.symbol !== "XAU" || data.currency !== "USD" || !observedPrice(data.price, 1e7)) {
    throw new Error("invalid_world_gold_quote");
  }
  const updated = publisherClock(data.updatedAt);
  if (updated > captured) throw new Error("future_world_gold_quote");
  return { xau: {
    value: data.price, unit: "USD", source: "gold-api.com", method: "reported_spot",
    publisher_updated_at: new Date(updated).toISOString(), provider_stale: false,
    captured_at: new Date(captured).toISOString(),
    kind: "spot_reference", trading_status: "unknown",
  } };
}

export function marketView(state, now = Date.now()) {
  return { providers: state.providers, quotes: Object.fromEntries(Object.entries(state.quotes).map(([id, quote]) => {
    const limit = (id === "xau" ? 4 : 25) * minute;
    return [id, { ...quote, stale: quote.provider_stale || now - Date.parse(quote.publisher_updated_at) > limit }];
  })) };
}

async function collectMarketSource(url, parse) {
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
