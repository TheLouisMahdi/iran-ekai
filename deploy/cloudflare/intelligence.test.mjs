import assert from "node:assert/strict";
import test from "node:test";
import { IntelligenceArchive, issueBaseline, scoreBaseline } from "./intelligence-archive.mjs";
import { createTools } from "./agent-tools.mjs";
import { runAgent } from "./agent.mjs";
import { searchNews } from "./research-search.mjs";
import worker from "./worker.mjs";

class MemoryStorage {
  values = new Map();
  pending = Promise.resolve();
  async get(key) { return structuredClone(this.values.get(key)); }
  async put(key, value) {
    for (const [name, row] of typeof key === "string" ? [[key, value]] : Object.entries(key)) {
      this.values.set(name, structuredClone(row));
    }
  }
  async delete(keys) { for (const key of [keys].flat()) this.values.delete(key); }
  async list({ prefix, reverse, limit } = {}) {
    const keys = [...this.values.keys()].filter(key => !prefix || key.startsWith(prefix)).sort();
    if (reverse) keys.reverse();
    return new Map(keys.slice(0, limit ?? keys.length).map(key => [key, structuredClone(this.values.get(key))]));
  }
  transaction(fn) {
    const next = this.pending.then(() => fn(this));
    this.pending = next.catch(() => {});
    return next;
  }
}

const base = "https://owner.test";
const email = "owner@example.invalid";
const ctx = { access: { aud: "test", getIdentity: async () => ({ email }) } };
const mutation = { Origin: base, "X-Ekai-Chat": "1", "Content-Type": "application/json" };
const returnMessage = message => ({ choices: [{ message }] });
const tool = (name, args, id = name) => ({ id, type: "function", function: { name, arguments: JSON.stringify(args) } });

function testEnv(run, storage = new MemoryStorage()) {
  return { OWNER_ACCESS_AUDIENCE: "test", OWNER_ACCESS_EMAIL: email, OWNER_LLM_ENABLED: "1", AI: { run },
    INTELLIGENCE: { getByName: name => {
      assert.equal(name, "owner-v1");
      const archive = new IntelligenceArchive({ storage });
      return { fetch: (url, init) => archive.fetch(new Request(url, init)) };
    } } };
}

function fetchWorker(env, path, init, identity = ctx) {
  return worker.fetch(new Request(base + path, init), env, identity);
}

function chat(env, question, extra = {}) {
  return fetchWorker(env, "/api/chat", { method: "POST", headers: mutation,
    body: JSON.stringify({ lang: "fa", question, use_model: true, ...extra }) });
}

test("private Worker executes model-requested tools, preserves evidence and reloads context on a new request", async () => {
  const question = "تورم رسمی و ارزش واقعی ۱۲۵ هزار تومان با تورم ۲۵ درصد چیست؟";
  const env = testEnv(async (model, input) => {
    assert.equal(model, "@cf/qwen/qwen3.8-27b");
    assert.equal(input.store, false);
    assert.ok(input.tools.some(def => def.function.name === "calculator"));
    assert.ok(input.tools.every(def => def.function.name !== "search_news"));
    if (input.messages.at(-1).role === "tool") {
      assert.equal(input.messages.at(-3).content, "");
      const replies = input.messages.slice(-2);
      assert.equal(replies[0].tool_call_id, "inflation");
      const inflation = JSON.parse(replies[0].content);
      assert.equal(inflation.data.latest.period, "1405-07");
      assert.equal(inflation.evidence[0].id, "E1");
      assert.equal(Object.hasOwn(inflation.evidence[0], "url"), false);
      assert.equal(Object.hasOwn(inflation.evidence[0], "payload_sha256"), false);
      assert.equal(replies[1].tool_call_id, "calculator");
      const calculation = JSON.parse(replies[1].content).data;
      assert.equal(calculation.value, 100_000);
      assert.equal(calculation.formula, "a / (1 + b / 100)");
      return returnMessage({ content: "تورم رسمی از مرکز آمار 【E1】. قدرت خرید برابر با ۱۰۰٬۰۰۰ تومان است." });
    }
    if (input.messages.at(-1).content === "واحدش چه بود؟") {
      assert.ok(input.messages.some(message => message.role === "user" && message.content === question));
      assert.ok(input.messages.some(message => message.role === "assistant" && /۱۰۰٬۰۰۰/.test(message.content)));
      return returnMessage({ content: "تومان." });
    }
    return returnMessage({ tool_calls: [tool("inflation", {}), tool("calculator", { operation: "real_value", a: 125_000, b: 25 })] });
  });
  const response = await chat(env, question);
  assert.equal(response.status, 200);
  const first = await response.json();
  assert.equal(first.method, "llm");
  assert.match(first.answer, /\[E1\]/);
  assert.deepEqual(first.trace.map(row => [row.name, row.status]), [["inflation", "ok"], ["calculator", "ok"]]);
  assert.equal(first.citations[0].name, "Statistical Center of Iran");
  assert.match(first.citations[0].url, /^https:\/\/amar\.org\.ir/);
  assert.equal((await (await chat(env, "واحدش چه بود؟")).json()).answer, "تومان.");
  assert.equal((await fetchWorker(env, "/api/memory", {}, {})).status, 403);
  const memory = await fetchWorker(env, "/api/memory");
  assert.equal(memory.headers.get("Cache-Control"), "no-store");
  const entries = await memory.json();
  assert.equal(entries.length, 2);
  assert.equal(entries.find(item => item.question === question).result.citations[0].id, "E1");
  assert.equal((await fetchWorker(env, "/api/memory", { method: "POST" })).status, 403);
  assert.equal((await fetchWorker(env, "/api/memory", { method: "POST", headers: mutation })).status, 200);
  assert.deepEqual(await (await fetchWorker(env, "/api/memory")).json(), []);
});

test("opt-out avoids hosted inference and hallucinated links or obsolete bindings degrade to the parser", async () => {
  let calls = 0;
  const env = testEnv(async () => {
    calls++;
    return returnMessage({ content: "تورم [E999]" });
  });
  const question = "آخرین تورم مرکز آمار چیست؟";
  assert.equal((await (await chat(env, question, { use_model: false })).json()).method, "deterministic_evidence");
  assert.equal(calls, 0);
  const degraded = await (await chat(env, question)).json();
  assert.equal(degraded.method, "deterministic_evidence");
  assert.equal(degraded.fallback_reason, "hosted_inference_failed");
  assert.doesNotMatch(degraded.answer, /E999/);
  assert.equal(calls, 1);
  const disabled = await (await chat({ ...env, OWNER_LLM_ENABLED: "0" }, question)).json();
  assert.equal(disabled.fallback_reason, "inference_disabled");
  assert.equal(calls, 1);
});

test("search only fetches the selected public publisher feed and rejects unrelated article links", async () => {
  const now = new Date("2026-11-30T10:00:00Z");
  const item = url => `<item><title>خبر نرخ ارز</title><link>${url}</link><pubDate>Fri, 27 Nov 2026 08:45:00 GMT</pubDate></item>`;
  const result = await searchNews({ query: "نرخ ارز", source: "irna" }, now, async url => {
    const parsed = new URL(url);
    assert.equal(parsed.origin, "https://www.irna.ir");
    assert.equal(parsed.pathname, "/rss");
    assert.equal(parsed.searchParams.get("kw"), "نرخ ارز");
    return new TextEncoder().encode(`<rss>${item("https://external.test/news/123456/a")}${item("https://www.irna.ir/news/123456/a")}</rss>`);
  });
  assert.equal(result.evidence.length, 1);
  assert.equal(result.evidence[0].url, "https://www.irna.ir/news/123456/a");
  assert.match(result.evidence[0].payload_sha256, /^[a-f0-9]{64}$/);
  await assert.rejects(searchNews({ query: "https://private.example", source: "mehr" }, now), /invalid_public_keywords/);
});

test("autonomous research accepts known evidence IDs and rejects model-supplied numeric claims", async () => {
  const now = new Date("2026-11-30T10:00:00Z");
  const plan = { question: "آیا نرخ ارز با عرضه تغییر می‌کند؟", finding: "گزارش دربارهٔ عرضه ارز است.", hypotheses: [
    "عرضه بیشتر شود.", "تقاضا تغییر کند."], missing_data: "حجم عرضه و تقاضا", next_test: "حجم و قیمت را مقایسه کن.", citation_ids: ["E1"] };
  let calls = 0;
  const result = await runAgent({ research: true, lang: "fa", now, question: "پژوهش منابع عمومی",
    sources: { search: true, download: async () => new TextEncoder().encode(`<rss><item><title>گزارش ارز</title>
      <link>https://www.irna.ir/news/123456/a</link><pubDate>Fri, 27 Nov 2026 08:45:00 GMT</pubDate></item></rss>`) },
    inference: { model: "fixture", async complete(_messages, definitions) {
      calls++;
      if (calls === 1) {
        assert.deepEqual(definitions.map(def => def.function.name), ["search_domestic"]);
        return { tool_calls: [tool("search_domestic", { query: "نرخ ارز" })] };
      }
      return { content: JSON.stringify(calls === 2 ? { ...plan, finding: "نرخ ۵۰۰۰ درصد شد." } : plan) };
    } },
  });
  assert.equal(result.status, "preliminary");
  assert.equal(result.citations[0].title, "گزارش ارز");
  assert.equal(result.citations[0].published_at, "2026-11-27T08:45:00.000Z");
  assert.doesNotMatch(result.answer, /۵۰۰۰/);
  assert.match(result.answer, /\[E1\]/);
});

test("forecast baseline is prospective, scores the exact target day and refuses pre-issue observations", () => {
  const sample = (day, publisher, value) => ({ day, sampled_at: `${day}T15:00:00Z`, quotes: { usd: {
    publisher_updated_at: publisher, value, source: "nerkhara", unit: "IRT", kind: "indicative",
  } } });
  const origin = sample("2026-11-28", "2026-11-28T14:55:00Z", 100_000);
  const target = sample("2026-11-29", "2026-11-29T14:55:00Z", 105_000);
  const forecast = issueBaseline([origin, target], origin.day, "2026-11-28T15:45:00Z");
  assert.equal(forecast.point, 100_000);
  assert.equal(forecast.target_day, target.day);
  assert.equal(forecast.interval, null);
  assert.equal(scoreBaseline(forecast, target).absolute_error, 5000);
  assert.equal(scoreBaseline(forecast, sample(target.day, origin.quotes.usd.publisher_updated_at, 100_000)), null);
  assert.equal(issueBaseline([origin], origin.day, "2026-11-28T14:59:00Z"), null);
});

test("persistent financial profile and scenarios stay within the exact-owner Worker boundary", async () => {
  const env = testEnv(async (_model, input) => {
    assert.ok(!JSON.stringify(input.messages).includes("73519871"));
    assert.ok(!input.tools.some(def => /profile/.test(def.function.name)));
    return returnMessage({ content: "سلام." });
  });
  const p = { monthly_income: 25_000_000, monthly_essentials: 20_000_000, liquid_savings: 73_519_871,
    obligations: 10_000_000, target_months: 12, risk: "low" };
  const post = (path, body, headers = mutation) => fetchWorker(env, path,
    { method: "POST", headers, body: JSON.stringify(body) });
  assert.equal((await fetchWorker(env, "/owner", {}, {})).status, 403);
  assert.equal((await fetchWorker(env, "/api/profile", {}, {})).status, 403);
  assert.equal((await post("/api/profile", p, { ...mutation, Origin: "https://other.example" })).status, 403);
  assert.equal((await post("/api/profile/scenario", { annual_inflation_percent: 25 })).status, 409);
  assert.equal((await post("/api/profile", { ...p, monthly_essentials: -1 })).status, 400);
  assert.equal((await post("/api/profile", p)).status, 200);
  assert.deepEqual(await (await fetchWorker(env, "/api/profile")).json(), { ...p, unit: "IRT" });
  const scenario = await (await post("/api/profile/scenario", { annual_inflation_percent: 25 })).json();
  assert.equal(scenario.monthly_essentials_at_horizon, 25_000_000);
  assert.equal(scenario.cash_flow_now, 5_000_000);
  assert.equal(scenario.real_value_of_current_liquidity_at_horizon, 50_815_897);
  assert.equal(scenario.guidance, "build_liquidity");
  assert.equal((await (await chat(env, "سلام")).json()).method, "llm");
  assert.equal((await post("/api/profile", { action: "clear" })).status, 200);
  assert.equal(await (await fetchWorker(env, "/api/profile")).json(), null);
  assert.match(await (await fetchWorker(env, "/owner")).text(), /lang="fa" dir="rtl"/);
  assert.match(await (await fetchWorker(env, "/en/owner")).text(), /lang="en" dir="ltr"/);
  const client = await (await fetchWorker(env, "/owner.js")).text();
  assert.match(client, /\^\\d\+/);
  assert.doesNotMatch(client, /innerHTML|localStorage|sessionStorage/);
});

test("monthly Brent windows retain source vintage and distinguish missing observations from measured change", async () => {
  const tools = createTools({}, new Date("2026-11-30T08:00:00Z"));
  const comparison = await tools.compare_brent_windows.run({ earlier_from: "2022-01", earlier_to: "2022-03",
    later_from: "2022-04", later_to: "2022-06" });
  assert.equal(comparison.data.earlier.periods.length, 3);
  assert.equal(comparison.data.later.complete, true);
  assert.ok(comparison.data.percent_change > 0);
  assert.equal(comparison.evidence[0].kind, "latest_only_archive");
  assert.match(comparison.evidence[0].payload_sha256, /^[0-9a-f]{64}$/);
  assert.equal((await tools.brent_history.run({ from: "2026-11", to: "2026-11" })).data.complete, false);
  await assert.rejects(tools.brent_history.run({ from: "2026-13", to: "2026-13" }), /invalid_month/);
});

test("daily forecasts retain independent candidates and alerts log transitions once", async () => {
  const archive = new IntelligenceArchive({ storage: new MemoryStorage() });
  const first = "2026-11-08";
  const samples = Array.from({ length: 22 }, (_, index) => {
    const day = new Date(Date.parse(first) + index * 86_400_000).toISOString().slice(0, 10);
    return { day, sampled_at: `${day}T15:00:00Z`, quotes: { usd: { value: 100_000 + index * 1000,
      publisher_updated_at: `${day}T14:55:00Z`, source: "nerkhara", unit: "IRT", kind: "indicative" } } };
  });
  const issued = await archive.updateForecast({ day: "2026-11-28", now: "2026-11-28T15:45:00Z", samples });
  assert.equal(issued.candidate_issued, true);
  await archive.updateForecast({ day: "2026-11-29", now: "2026-11-29T15:45:00Z", samples });
  const forecasts = await (await archive.fetch(new Request("https://intelligence.invalid/forecasts"))).json();
  const scored = forecasts.filter(row => row.target_day === "2026-11-29");
  assert.deepEqual(scored.map(row => row.method).sort(), ["median_drift_7_v1", "persistence_v1"]);
  assert.ok(scored.every(row => row.outcome.status === "scored"));
  assert.ok(scored.some(row => row.interval?.calibrated === false));
  for (const [day, state] of [["2026-11-28", true], ["2026-11-29", true], ["2026-11-30", true], ["2026-12-01", false]]) {
    await archive.updateAlerts({ checked_at: `${day}T15:45:00Z`, checks: { cpi_original: state } });
  }
  const monitor = await (await archive.fetch(new Request("https://intelligence.invalid/operations"))).json();
  assert.deepEqual(monitor.alerts.transitions.map(event => event.status), ["resolved", "open"]);
  assert.deepEqual(monitor.alerts.active, {});
  assert.equal(monitor.alerts.proposals.length, 1);
  const proposal = monitor.alerts.proposals[0];
  assert.equal(proposal.status, "pending");
  const review = () => archive.fetch(new Request("https://intelligence.invalid/operations/proposal", {
    method: "POST", body: JSON.stringify({ id: proposal.id, status: "accepted" }),
  }));
  assert.equal((await (await review()).json()).status, "accepted");
  assert.equal((await review()).status, 409);
});

test("scheduled Persian suite shares quota, isolates private memory and retains ungraded attempts",async t=>{
  const {scheduledEvaluation}=await import("./evaluation.mjs");
  const store=new MemoryStorage();
  await store.put("model-history",[{question:"private context",answer:"private answer"}]);
  let calls=0;
  const env=testEnv(async (_model,input)=>{
    assert.doesNotMatch(JSON.stringify(input.messages),/private context|private answer/);
    calls++;return returnMessage({content:"نمونهٔ پاسخ"});
  },store);
  const namespace=env.INTELLIGENCE.getByName("owner-v1");
  const ask=async(path,body)=>(await namespace.fetch("https://intelligence.invalid"+path,{method:"POST",body:JSON.stringify(body)})).json();
  let at=Date.parse("2026-12-02T23:50:00Z");
  t.mock.method(Date,"now",()=>at);
  await scheduledEvaluation(env,{},ask,at);await scheduledEvaluation(env,{},ask,at);
  assert.equal(calls,1);
  const read=await ask("/evaluation-results",{id:"FA-001"});
  assert.equal(read.records.length,1);assert.equal(read.records[0].grade,"ungraded");assert.equal(read.next_case,"FA-002");
  assert.equal((await store.list({prefix:"turn:"})).size,0);
  assert.equal((await store.get("model-history"))[0].question,"private context");
  at+=60000;await store.put("quota",{day:"2026-12-02",used:6});await scheduledEvaluation(env,{},ask,at);
  assert.equal(calls,1);assert.equal((await store.get("quota")).used,6);
});

test("opted-in forecast turns persist without spending owner inference quota", async () => {
  const storage = new MemoryStorage();
  const today = new Date().toISOString().slice(0, 10);
  await storage.put("quota", { day:today, used:8 });
  const env = testEnv(assert.fail, storage);
  const question = "پیش‌بینی دلار یک سال دیگر چیست؟";
  const result = await (await chat(env, question)).json();
  assert.equal(result.method, "forecast_analysis");
  const history = await (await fetchWorker(env, "/api/memory")).json();
  assert.equal(history[0].question, question);
  assert.equal((await storage.get("quota")).used, 8);
  await chat(env, "دلار برای سه ماه بعد؟", { use_model:false });
  assert.equal((await (await fetchWorker(env, "/api/memory")).json()).length, 1);
});
