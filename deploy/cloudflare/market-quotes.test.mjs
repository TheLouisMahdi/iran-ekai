import assert from "node:assert/strict";
import test from "node:test";
import { marketView, MarketQuoteArchive, parseDomestic, parseWorldGold } from "./market-quotes.mjs";

const now = Date.parse("2026-11-29T17:55:00Z");
const local = {
  api: "nerkhara/v1", documentation: "https://nerkhara.com/en/api/", generated_utc: "2026-11-29T17:54:07",
  stale: false, items: [
    { id: "usd", family: "currency", unit: "IRT", price: 300835, method: "average", updated_utc: "2026-11-29T17:54:00", stale: false },
    { id: "gold-18k", family: "gold", unit: "IRT", price: 26556251, method: "average", updated_utc: "2026-11-29T17:54:00", stale: false },
    { id: "xau", family: "metal", unit: "USD", price: 4163.4, method: "average", updated_utc: "2026-09-30T09:16:39", stale: true },
  ],
};
const gold = { symbol: "XAU", currency: "USD", price: 3668.5, updatedAt: "2026-11-29T17:54:45Z" };

test("validates domestic prices without mixing the world ounce or rial and toman", () => {
  const quotes = parseDomestic(local, now);
  assert.deepEqual(Object.keys(quotes), ["usd", "gold-18k"]);
  assert.equal(quotes.usd.unit, "IRT");
  assert.equal(quotes.usd.trading_status, "unknown");
  assert.equal(quotes.usd.publisher_updated_at, "2026-11-29T17:54:00.000Z");
  assert.throws(() => parseDomestic({ ...local, items: [{ ...local.items[0], unit: "IRR" }] }, now), /no_valid_domestic_quotes/);
  assert.throws(() => parseDomestic({ ...local, items: [local.items[0], local.items[0]] }, now), /duplicate/);
});

test("source timestamps and age drive quote freshness", () => {
  const xau = parseWorldGold(gold, now).xau;
  const quotes = { ...parseDomestic(local, now), xau };
  assert.equal(xau.unit, "USD");
  assert.equal(xau.kind, "spot_reference");
  assert.equal(marketView({ quotes }, now).quotes.xau.stale, false);
  assert.equal(marketView({ quotes }, now + 5 * 60_000).quotes.xau.stale, true);
  assert.equal(marketView({ quotes }, now + 5 * 60_000).quotes.usd.stale, false);
  assert.equal(marketView({ quotes }, now + 30 * 60_000).quotes.usd.stale, true);
  assert.throws(() => parseWorldGold({ ...gold, updatedAt: "2026-11-29T17:56:00Z" }, now), /future/);
});

test("domestic polling is bounded and unavailable providers keep the last verified quote", async t => {
  const memory = new Map();
  const archive = new MarketQuoteArchive({ storage: {
    get: async key => memory.get(key),
    put: async (key, value) => memory.set(key, value),
    list: async ({ prefix, end }) => new Map([...memory].filter(([key]) => key.startsWith(prefix) && (!end || key < end))),
    delete: async keys => keys.map(key => memory.delete(key)),
  } });
  t.mock.method(Date, "now", () => now);
  let available = true;
  const fetch = t.mock.method(globalThis, "fetch", async url => {
    if (!available) return new Response("", { status: 503 });
    return Response.json(url.includes("nerkhara.com") ? local : gold);
  });
  const first = await archive.refresh(now);
  assert.equal(first.nerkhara.status, "available");
  assert.equal(first["gold-api.com"].status, "available");
  await archive.refresh(now);
  assert.equal(fetch.mock.callCount(), 2);
  available = false;
  const next = await archive.refresh(now + 60_000);
  assert.equal(fetch.mock.callCount(), 3);
  assert.equal(next.nerkhara.slot, now);
  assert.equal(next["gold-api.com"].reason, "unexpected_origin_response_503");
  assert.equal(memory.get("state").quotes.xau.value, gold.price);
  const report = await archive.fetch(new Request("https://market.test/history"));
  const days = await report.json();
  assert.equal(days.length, 1);
  assert.equal(days[0].day, "2026-11-29");
  assert.equal(days[0].quotes.usd.value, local.items[0].price);
});
