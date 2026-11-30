import assert from "node:assert/strict";
import test from "node:test";
import worker from "./worker.mjs";

const ctx = { access: { aud: "ui-test", getIdentity: async () => ({ email: "owner@example.invalid" }) } };
const quote = { value: 304500, publisher_updated_at: "2026-11-29T16:00:00.000Z", stale: false };
const samples = [
  { day: "2026-11-25", quotes: { usd: { value: 302000 } } },
  { day: "2026-11-29", quotes: { usd: quote, eur: { value: 350000 } } },
];
const env = {
  OWNER_ACCESS_AUDIENCE: "ui-test", OWNER_ACCESS_EMAIL: "owner@example.invalid",
  MARKET_QUOTES: { getByName: () => ({ fetch: path => Response.json(path.endsWith("/history")
    ? samples : { quotes: { usd: quote }, providers: {} }) }) },
};
const get = (path, context = ctx, options) =>
  worker.fetch(new Request("https://owner.test" + path, options), env, context);

test("market pages display original prices with locale-specific formatting and omit incomplete chart series", async () => {
  const markets = await (await get("/markets.json")).json();
  const history = await (await get("/market-history.json")).json();
  assert.deepEqual(markets.quotes.usd, quote);
  assert.deepEqual(history.samples, samples);
  for (const [route, locale, dir, amount] of [
    ["/", "en", "ltr", "304,500"],
    ["/fa", "fa", "rtl", "۳۰۴٬۵۰۰"],
  ]) {
    const page = await (await get(route)).text();
    assert.ok(page.includes(`lang="${locale}" dir="${dir}"`));
    assert.equal(page.match(new RegExp(`data-value>${amount}</bdi>`, "gu")).length, 2);
    const archive = page.split('aria-labelledby="history-title"')[1].split("</article>")[0];
    assert.equal(archive.match(/class="chart-point"/g).length, 2);
    assert.match(page, /aria-labelledby="snapshot-title"/);
    assert.match(page, /class="market-values.*role="region" tabindex="0"/);
  }
});

test("first-party rendering assets use the existing exact-owner gate, including HEAD", async () => {
  for (const [path, mime] of [
    ["/ui/markdown.js", "text/javascript"],
    ["/ui/math.js", "text/javascript"],
    ["/ui/vazirmatn.woff2", "font/woff2"],
  ]) {
    assert.equal((await get(path, {})).status, 403);
    const response = await get(path);
    assert.ok(response.headers.get("content-type").startsWith(mime));
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.arrayBuffer();
    assert.ok(body.byteLength > 1000);
    if (mime === "font/woff2") assert.equal(Buffer.from(body).subarray(0, 4).toString(), "wOF2");
    assert.equal(await (await get(path, ctx, { method: "HEAD" })).text(), "");
  }
});
