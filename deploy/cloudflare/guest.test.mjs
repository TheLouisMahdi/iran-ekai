import test from "node:test";
import assert from "node:assert/strict";
import guest, { GuestBudget } from "./guest-worker.mjs";

const origin = "https://thelouismahdi.github.io";
const address = "https://iran-ekai-public-assistant.poimu80.workers.dev";
function post(data) {
  return new Request(address + "/api/chat", { method: "POST", headers: {
    Origin: origin, "Content-Type": "application/json", "X-Ekai-Chat": "1",
  }, body: JSON.stringify({ question: "What is inflation?", lang: "en", ...data }) });
}

test("guest inference uses only request-local history, even with owner fields in the request", async () => {
  const inputs = [];
  const env = {
    GUEST_RATE: { limit: async () => ({ success: true }) },
    GUEST_BUDGET: { getByName: () => ({ fetch: () => new Response(null, {status:204}) }) },
    AI: { run: async (_name, args) => { inputs.push(structuredClone(args)); return {response:"Purchasing power falls."}; } },
  };
  const withHistory = await guest.fetch(post({history:[{question:"guest one",answer:"earlier reply"}], owner:"owner-v1"}), env);
  assert.equal((await withHistory.json()).method,"llm");
  const independent = await guest.fetch(post({}), env);
  assert.equal(independent.headers.get("cache-control"),"no-store");
  assert.match(JSON.stringify(inputs[0].messages), /guest one/);
  assert.doesNotMatch(JSON.stringify(inputs[1].messages), /guest one|earlier reply|owner-v1/);
  assert.equal(inputs[0].store,false);
  for (const path of ["/api/memory","/api/profile","/api/research","/owner"]) {
    assert.equal((await guest.fetch(new Request(address + path),{})).status,404);
  }
  const invalid = await guest.fetch(post({history:[{question:"x",answer:"a".repeat(510)}]}),env);
  assert.equal(invalid.status,400);
  assert.equal((await guest.fetch(new Request(address+"/api/chat",{method:"POST"}),{})).status,403);
});

test("public daily cap stores only aggregate usage and falls back without invoking AI", async () => {
  const state = new Map();
  const budget = new GuestBudget({storage:{transaction: fn=>fn({get:k=>state.get(k),put:(k,v)=>state.set(k,v)})}});
  for (let i=0;i<40;i++) assert.equal((await budget.fetch()).status,204);
  assert.equal((await budget.fetch()).status,429);
  const res = await guest.fetch(post({ question:"10000 rials to tomans" }), {
    GUEST_RATE:{limit:async()=>({success:true})}, GUEST_BUDGET:{getByName:()=>budget}, AI:{run:assert.fail},
  });
  const data = await res.json();
  assert.equal(data.method,"deterministic_evidence");
  assert.equal(data.fallback_reason,"daily_budget_exhausted");
  assert.deepEqual(Object.keys(state.get("usage")).sort(),["day","used"]);
  assert.equal((await guest.fetch(post({}),{GUEST_RATE:{limit:async()=>({success:false})}})).status,429);
});
