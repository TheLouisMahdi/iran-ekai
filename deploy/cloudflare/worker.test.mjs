import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import worker from "./worker.mjs";

function request(path, init) {
  return worker.fetch(new Request(new URL(path, "https://pilot.test"), init));
}

test("public snapshot is exact, attributed and explicitly comparative", async () => {
  const result = request("/snapshot.json");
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

test("health measures the public artifact and states its coverage", async () => {
  const result = request("/healthz");
  const data = await result.json();
  assert.equal(result.headers.get("Cache-Control"), "no-store");
  assert.equal(data.surface, "public_archive_pilot");
  assert.equal(data.upstream_probed, false);
});

test("English and Persian render the same public values with direction and citations", async () => {
  for (const [url, lang, dir] of [["/", "en", "ltr"], ["/fa", "fa", "rtl"]]) {
    const result = request(url);
    const html = await result.text();
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("X-Content-Type-Options"), "nosniff");
    assert.match(result.headers.get("Content-Security-Policy"), /frame-ancestors 'none'/);
    assert.ok(html.includes(`<html lang="${lang}" dir="${dir}">`));
    assert.ok(html.includes("42.1712244965444"));
    assert.match(html, /href="https:\/\/api\.worldbank\.org\//);
    assert.doesNotMatch(html, /<script|<form/);
  }
  assert.match(request("/style.css").headers.get("Content-Type"), /^text\/css/);
});

test("only fixed public paths and read-only methods are available", async () => {
  for (const url of ["/admin", "/private", "/.env", "/open?url=https%3A%2F%2Fexample.org"]) {
    const result = request(url);
    assert.equal(result.status, 404);
    assert.equal(await result.text(), "Not found\n");
  }
  const head = request("/snapshot.json", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  const post = request("/snapshot.json", { method: "POST" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("Allow"), "GET, HEAD");
  assert.equal(post.headers.get("Set-Cookie"), null);
});
