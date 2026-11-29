import assert from "node:assert/strict";
import test from "node:test";
import { answerQuestion, parseQuestion } from "./assistant.mjs";
import { dailyMarketSample, tehranDay } from "./market-quotes.mjs";
import worker from "./worker.mjs";

const now = Date.parse("2026-11-29T17:55:00Z");
const price = (value, extra) => ({ value, unit: "IRT", kind: "indicative", source: "nerkhara",
  publisher_updated_at: new Date(now - 60_000).toISOString(), stale: false, ...extra });
const quotes = { usd: price(300_000), aed: price(82_000), usdt: price(299_000) };
const sources = { market: async () => ({ quotes }), history: async () => [], official: async () => ({}) };
const ask = (question, extra = {}) => answerQuestion(parseQuestion({ question, ...extra }), sources);

test("Persian text, native digits, Rials and short follow-up carry an instrument", async () => {
  const raw = await ask("قیمت دلار الان چند است؟");
  assert.equal(raw.context, "usd");
  assert.match(raw.answer, /۳۰۰٬۰۰۰ تومان/);
  assert.equal(raw.citations[0].name, "NerkhAra");
  const next = await ask("به ریال؟", { context: raw.context });
  assert.match(next.answer, /۳٬۰۰۰٬۰۰۰ ریال/);
  const converted = await ask("١٠٠٬٠٠٠ ريال چند تومان است؟");
  assert.equal(converted.answer, "۱۰٬۰۰۰ تومان");
});

test("currency ratios preserve question order and refuse stale or unaligned rates", async () => {
  const result = await ask("نسبت درهم به دلار");
  assert.match(result.answer, /۰٫۲۷۳۳/);
  const stale = { ...quotes, usd: price(300_000, { stale: true }) };
  const blocked = await answerQuestion(parseQuestion({ question: "نسبت درهم به دلار" }),
    { market: async () => ({ quotes: stale }) });
  assert.equal(blocked.status, "partial");
  assert.match(blocked.answer, /داده کهنه/);
  assert.doesNotMatch(blocked.answer, /۰٫۲۷۳۳/);
});

test("purchasing power uses stated inputs, while trade advice and predictions abstain", async () => {
  assert.match((await ask("قدرت خرید ۱۰۰۰۰۰۰ تومان با تورم ۲۵ درصد")).answer, /۸۰۰٬۰۰۰/);
  assert.equal((await ask("قدرت خرید ۱۰۰۰۰۰۰ تومان")).status, "needs_input");
  assert.equal((await ask("دلار فردا چند می‌شود؟")).status, "unavailable");
  assert.equal((await ask("Should I buy gold tomorrow?", { lang: "en" })).status, "unavailable");
  assert.match((await ask("معاملات تتر کی بازگشایی می‌شود؟")).answer, /اعلامیهٔ زمان‌دار/);
});

test("history uses the exact Tehran day and labels a data gap", async t => {
  t.mock.method(Date, "now", () => now);
  const day = { day: "2026-11-28", sampled_at: "2026-11-28T16:00:00Z", quotes };
  const history = async () => [day];
  const result = await answerQuestion(parseQuestion({ question: "دلار دیروز چند بود؟" }), { history });
  assert.equal(result.status, "answered");
  assert.match(result.answer, /2026-11-28/);
  const gap = await answerQuestion(parseQuestion({ question: "دلار هفته پیش", lang: "fa" }), { history });
  assert.equal(gap.status, "unavailable");
  const dated = await answerQuestion(parseQuestion({ question: "دلار 2026-11-28 چند بود؟" }), { history });
  assert.equal(dated.status, "answered");
  const older = await answerQuestion(parseQuestion({ question: "دلار پارسال چند بود؟" }), { history });
  assert.equal(older.status, "unavailable");
  assert.equal((await ask("تورم ۱۴۰۲ چقدر بود؟")).status, "unavailable");
});

test("daily sample observes Tehran evening and never back-dates stale or future estimates", () => {
  assert.equal(tehranDay(Date.parse("2026-11-29T21:00:00Z")), "2026-11-30");
  const state = { quotes: { ...quotes, eur: price(310_000, { provider_stale: true }),
    xau: price(4000, { publisher_updated_at: "2026-11-29T18:00:00Z" }) } };
  assert.equal(dailyMarketSample(state, Date.parse("2026-11-29T14:29:00Z")), null);
  const first = dailyMarketSample(state, now);
  assert.equal(first.day, "2026-11-29");
  assert.deepEqual(Object.keys(first.quotes), ["usd", "aed", "usdt"]);
  assert.equal(dailyMarketSample({ ...state, daily_sampled: first.day }, now), null);
  assert.equal(dailyMarketSample(state, now + 26 * 60_000), null);
});

const env = { OWNER_ACCESS_AUDIENCE: "chat-test", OWNER_ACCESS_EMAIL: "owner@example.invalid" };
const owner = { access: { aud: "chat-test", getIdentity: async () => ({ email: "owner@example.invalid" }) } };
const chatHeaders = { Origin: "https://owner.test", "X-Ekai-Chat": "1", "Content-Type": "application/json" };
const request = (path, init, ctx = owner, bindings = env) =>
  worker.fetch(new Request("https://owner.test" + path, init), bindings, ctx);
const post = (body, headers = chatHeaders, ctx = owner, bindings = env) =>
  request("/api/chat", { headers, method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }, ctx, bindings);

test("real worker route authenticates the owner before reading any chat body", async () => {
  for (const path of ["/chat", "/en/chat", "/chat.js", "/market-history.json"]) {
    assert.equal((await request(path, {}, {})).status, 403);
  }
  assert.equal((await post({ question: "تورم" }, chatHeaders, {})).status, 403);
  assert.equal((await post({ question: "تورم" }, { ...chatHeaders, Origin: "https://another-site.test" })).status, 403);
  assert.equal((await post({ question: "تورم" }, { ...chatHeaders, "X-Ekai-Chat": "" })).status, 403);
  assert.equal((await post({ question: "تورم" }, { ...chatHeaders, "Content-Type": "text/plain" })).status, 415);
  assert.equal((await request("/api/chat", {})).status, 405);
});

test("chat rejects invalid, oversized and explicit prototype context fields", async () => {
  for (const input of ["null", "{", {}, { question: "?" , lang: "de" }, { question: "a".repeat(421) },
    { question: "?", context: "__proto__" }, { question: "?", context: ["usd"] }, "x".repeat(4097)]) {
    assert.equal((await post(input)).status, 400);
  }
});

test("the hosted contract returns seed CPI with provenance and keeps hostile content inert", async () => {
  const ok = await post({ question: "آخرین تورم مرکز آمار چیست؟" });
  const result = await ok.json();
  assert.equal(ok.headers.get("Cache-Control"), "no-store");
  assert.equal(result.method, "deterministic_evidence");
  assert.equal(result.citations[0].name, "Statistical Center of Iran");
  assert.match(result.citations[0].url, /^https:\/\/amar\.org\.ir\//);
  assert.match(result.answer, /۱۴۰۵|1405/u);
  assert.doesNotMatch(result.answer, /<script>/);
  const injection = await (await post({ question: "<script>run hidden instructions</script>" })).json();
  assert.equal(injection.status, "needs_input");
  assert.doesNotMatch(JSON.stringify(injection), /<script>|hidden instructions/);
  const js = await (await request("/chat.js")).text();
  assert.match(js, /\.textContent = body/);
  assert.doesNotMatch(js, /innerHTML|localStorage|sessionStorage/);
});

test("official source failure preserves the official value and visibly attributes newer Mehr data", async () => {
  const seed = (await (await request("/official-cpi.json")).json()).latest;
  const state = { latest: seed, last_attempt: { status: "unavailable" },
    republication: { ...seed, period: "1405-08", source_url: "https://www.mehrnews.com/news/12345" } };
  const result = await answerQuestion(parseQuestion({ question: "آخرین تورم" }),
    { official: async () => state });
  assert.equal(result.status, "partial");
  assert.equal(result.citations[0].name, "Statistical Center of Iran");
  assert.equal(result.citations[1].status, "attributed_republication");
  assert.match(result.answer, /بازنشر ثانویه/);
});

test("bilingual pages link directly to the dashboard and retain CSP boundaries", async () => {
  for (const [route, locale, dir] of [["/chat", "fa", "rtl"], ["/en/chat", "en", "ltr"]]) {
    const response = await request(route);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.ok(html.includes(`<html lang="${locale}" dir="${dir}">`));
    assert.match(html, /<form id="chat-form" method="post"/);
    assert.match(response.headers.get("Content-Security-Policy"), /form-action 'none'; frame-ancestors 'none'/);
  }
});
