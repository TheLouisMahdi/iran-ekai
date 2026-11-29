import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import worker from "./worker.mjs";

const bindings = { OWNER_ACCESS_AUDIENCE: "test-pilot-application", OWNER_ACCESS_EMAIL: "owner@example.invalid" };
const owner = { access: { aud: bindings.OWNER_ACCESS_AUDIENCE, getIdentity: async () => ({ email: "Owner@example.invalid" }) } };

function request(path, init, env = bindings, context = owner) {
  return worker.fetch(new Request(new URL(path, "https://pilot.test"), init), env, context);
}

test("every endpoint denies requests without the configured owner and Access audience", async () => {
  const headers = { "Cf-Access-Authenticated-User-Email": bindings.OWNER_ACCESS_EMAIL };
  for (const path of ["/", "/fa", "/style.css", "/healthz", "/snapshot.json", "/official-cpi.json", "/markets.json", "/markets.js"]) {
    const denied = await request(path, { headers }, bindings, {});
    assert.equal(denied.status, 403);
    assert.equal(await denied.text(), "Access required\n");
    assert.equal(denied.headers.get("Cache-Control"), "no-store");
  }
  for (const [env, context] of [
    [{}, owner],
    [bindings, { access: { ...owner.access, aud: "another-application" } }],
    [bindings, { access: { ...owner.access, getIdentity: async () => ({ email: "other@example.invalid" }) } }],
    [bindings, { access: { ...owner.access, getIdentity: async () => null } }],
    [bindings, { access: { ...owner.access, getIdentity: async () => { throw Error("lookup failed"); } } }],
  ]) {
    const denied = await request("/snapshot.json", { method: "HEAD" }, env, context);
    assert.equal(denied.status, 403);
    assert.equal(await denied.text(), "");
  }
});

test("snapshot is exact, attributed and explicitly comparative", async () => {
  const result = await request("/snapshot.json");
  const data = await result.json();
  const raw = await readFile(new URL("../../evidence/worldbank_live_raw.json", import.meta.url));
  assert.equal(result.status, 200);
  assert.equal(data.payload_sha256, createHash("sha256").update(raw).digest("hex"));
  assert.equal(data.scope, "comparative_archive");
  assert.equal(data.availability_status, "latest_only");
  assert.equal(data.license, "CC BY 4.0");
  assert.equal(data.indicator, "FP.CPI.TOTL.ZG");
  assert.equal(data.observations.length, 6);
  assert.deepEqual(data.observations.at(-1), { year: 2025, value: "42.1712244965444" });
});

test("health measures the archive and states its coverage", async () => {
  const result = await request("/healthz");
  const data = await result.json();
  assert.equal(result.headers.get("Cache-Control"), "no-store");
  assert.equal(data.surface, "archive_pilot");
  assert.equal(data.upstream_probed, false);
});

test("English and Persian render the same public values with direction and citations", async () => {
  for (const [url, lang, dir] of [["/", "en", "ltr"], ["/fa", "fa", "rtl"]]) {
    const result = await request(url);
    const html = await result.text();
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("X-Content-Type-Options"), "nosniff");
    assert.match(result.headers.get("Content-Security-Policy"), /frame-ancestors 'none'/);
    assert.ok(html.includes(`<html lang="${lang}" dir="${dir}">`));
    assert.ok(html.includes("42.1712244965444"));
    assert.match(html, /href="https:\/\/api\.worldbank\.org\//);
    assert.doesNotMatch(html, /<form/);
    assert.deepEqual(html.match(/<script[^>]*>/g), ['<script src="/markets.js" defer>']);
    assert.match(result.headers.get("Content-Security-Policy"), /script-src 'self'; connect-src 'self'/);
  }
  assert.match((await request("/style.css")).headers.get("Content-Type"), /^text\/css/);
});

test("only fixed archive paths and read-only methods are available to the owner", async () => {
  for (const url of ["/admin", "/private", "/.env", "/open?url=https%3A%2F%2Fexample.org"]) {
    const result = await request(url);
    assert.equal(result.status, 404);
    assert.equal(await result.text(), "Not found\n");
  }
  const head = await request("/snapshot.json", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  const post = await request("/snapshot.json", { method: "POST" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("Allow"), "GET, HEAD");
  assert.equal(post.headers.get("Set-Cookie"), null);
});

test("official CPI is labeled and separate from the comparative archive", async () => {
  const state = await (await request("/official-cpi.json")).json();
  assert.equal(state.latest.scope, "national_households");
  assert.equal(state.latest.verification, "reviewed_official_pdf");
  assert.equal(state.last_attempt, null);
  const english = await (await request("/")).text();
  const persian = await (await request("/fa")).text();
  assert.match(english, /Statistical Center of Iran/);
  assert.match(persian, /مرکز آمار ایران/);
  assert.ok(english.indexOf("official-title") < english.indexOf("snapshot-title"));
  assert.equal((await request("/official-cpi.json", { method: "POST" })).status, 405);
});

test("the private market endpoint and first-party refresh script are read-only", async () => {
  const state = await (await request("/markets.json")).json();
  assert.deepEqual(state, { quotes: {}, providers: {} });
  assert.match((await request("/markets.js")).headers.get("Content-Type"), /^text\/javascript/);
  assert.equal((await request("/markets.json", { method: "POST" })).status, 405);
});
