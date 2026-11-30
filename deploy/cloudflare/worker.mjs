import {scheduledEvaluation} from "./evaluation.mjs";
import { forecastQuery, scenarioQuery } from "./prediction-query.mjs";
import snapshot from "./snapshot.json" with { type: "json" };
import { initialState, OfficialCpiArchive } from "./official-cpi.mjs";
import { initialMarketState, MarketQuoteArchive } from "./market-quotes.mjs";
import { marketClient } from "./market-client.mjs";
import { parseQuestion } from "./assistant.mjs";
import { chatClient } from "./chat-client.mjs";
import { ownerPage, ownerClient } from "./owner-panel.mjs";
import { IntelligenceArchive } from "./intelligence-archive.mjs";
import { answerWithIntelligence, intelligenceRequest, ownerInferenceEnabled, runResearch, scheduledIntelligence } from "./intelligence-runtime.mjs";

import { archivedMarkets, marketPanel, oilHistory, referenceHistory } from "./ui-market.mjs";
import { chatPage } from "./ui-chat.mjs";
import { escape, sectionHeading, shell } from "./ui-shell.mjs";
import { style } from "./ui-style.mjs";
import assets from "./ui-vendor/assets.json" with { type: "json" };

export { OfficialCpiArchive, MarketQuoteArchive, IntelligenceArchive };

const officialArchive = env => env?.OFFICIAL_CPI?.getByName("national");
const marketArchive = env => env?.MARKET_QUOTES?.getByName("current");
const marketCron = "* * * * *";

const securityHeaders = {
  "Content-Security-Policy": "default-src 'none'; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

function cpiRows(lang, observation) {
  const fa = lang === "fa";
  const labels = fa ? ["شاخص قیمت مصرف‌کننده", "تورم ماهانه (درصد)", "تورم نقطه‌به‌نقطه (درصد)", "تورم دوازده‌ماهه (درصد)"]
    : ["Consumer price index", "Monthly inflation (%)", "Year-on-year inflation (%)", "Twelve-month inflation (%)"];
  const values = [observation.index, observation.monthly_percent, observation.year_on_year_percent, observation.twelve_month_percent];
  const format = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return labels.map((label, i) => `<tr><th scope="row">${label}</th><td><bdi>${format.format(Number(values[i]))}</bdi></td></tr>`).join("");
}

function officialPanel(lang, { latest, last_attempt: attempt, republication }) {
  const fa = lang === "fa";
  const status = attempt?.status === "unavailable"
    ? (fa ? "آخرین دریافت ناموفق بود. آخرین دادهٔ تأییدشده نمایش داده می‌شود." : "The latest check failed. Showing the last verified release.")
    : attempt ? (fa ? "منبع رسمی بررسی شد." : "Official source checked.")
      : (fa ? "گزارش رسمی تأییدشده. نتیجهٔ نخستین بررسی زمان‌بندی‌شده هنوز ثبت نشده است."
        : "Verified official release. No scheduled check has been recorded yet.");
  return `<article class="panel data-panel" aria-labelledby="official-title">
  ${sectionHeading("official-title", fa ? "شاخص ملی قیمت مصرف‌کننده" : "National consumer price index", "markets")}
  <p class="source-meta">${fa ? "مرکز آمار ایران · کل خانوارهای کشور" : "Statistical Center of Iran · All households nationwide"} ·
  <bdi>${escape(latest.period)}</bdi> · ${fa ? "سال پایه" : "Base year"} <bdi>${latest.base_year}</bdi></p>
  <p>${status} ${attempt ? `<bdi>${escape(attempt.checked_at)}</bdi>` : ""}</p>
  <table><tbody>${cpiRows(lang, latest)}</tbody></table>
  <footer class="source-links"><a href="${escape(latest.source_url)}">${fa ? "سند اصلی مرکز آمار" : "Official SCI release"}</a> ·
  <a href="/official-cpi.json">${fa ? "داده و وضعیت دریافت" : "Data and collection status"}</a></footer>
  ${republication && republication.period >= latest.period ? `<section aria-labelledby="mehr-title">
    <h3 id="mehr-title">${fa ? "بازنشر خبرگزاری مهر به نقل از مرکز آمار" : "Mehr News Agency, citing SCI"}</h3>
    <p>${fa ? "ماه شمسی" : "Solar Hijri month"} <bdi>${escape(republication.period)}</bdi> ·
    ${fa ? "آخرین بررسی مسیر مهر" : "Latest Mehr check"} <bdi>${escape(attempt?.republication?.checked_at ?? republication.retrieved_at)}</bdi>
    ${attempt?.republication?.status === "unavailable" ? (fa ? " · آخرین بررسی ناموفق" : " · Latest check failed") : ""}</p>
    ${republication.period > latest.period ? `<table><tbody>${cpiRows(lang, republication)}</tbody></table>` : ""}
    <a href="${escape(republication.source_url)}">${fa ? "گزارش خبرگزاری مهر" : "Mehr article"}</a>
  </section>` : ""}
  </article>`;
}

async function officialState(env) {
  const archive = officialArchive(env);
  if (!archive) return initialState;
  try {
    const result = await archive.fetch("https://official-cpi.invalid/state");
    if (result.ok) return await result.json();
  } catch {
    // Keep the reviewed release available during a storage incident.
  }
  return { ...initialState, last_attempt: { status: "unavailable", checked_at: "", reason: "archive_unavailable" } };
}

async function marketState(env) {
  const archive = marketArchive(env);
  if (!archive) return initialMarketState;
  try {
    const result = await archive.fetch("https://market-quotes.invalid/state");
    if (result.ok) return await result.json();
  } catch {
    // Keep the official panel available if market storage is unavailable.
  }
  return { quotes: {}, providers: { nerkhara: { status: "unavailable" }, "gold-api.com": { status: "unavailable" } } };
}

function dashboard(lang, official, markets, history) {
  const title = lang === "fa" ? "نمای کلی بازار" : "Market overview";
  return shell(lang, "markets", title, `<div class="page-heading"><h1>${title}</h1></div>
    <div class="dashboard-layout">${marketPanel(lang, markets)}
      <div class="data-stack">${officialPanel(lang, official)}${archivedMarkets(lang, history)}${referenceHistory(lang)}${oilHistory(lang)}</div>
    </div>`, ["/markets.js"]);
}
async function marketHistory(env) {
  const archive = marketArchive(env);
  if (!archive) return null;
  try {
    const result = await archive.fetch("https://market-quotes.invalid/history");
    if (result.ok) return await result.json();
  } catch {
    // History is optional while a storage incident is in progress.
  }
  return null;
}

async function readJson(request) {
  if (!request.body || Number(request.headers.get("content-length")) > 4096) return null;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(4096);
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > bytes.length) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, size);
      size += value.length;
    }
    const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

const hasJson = request => /^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? "");

async function chatResponse(request, url, env) {
  const json = (body, status = 200) => response(request, JSON.stringify(body), "application/json", { status });
  if (!isChatOrigin(request, url)) {
    return json({ error: "same_origin_required" }, 403);
  }
  if (!hasJson(request)) return json({ error: "json_required" }, 415);
  const payload = await readJson(request);
  const question = parseQuestion(payload);
  if (!question || (payload.use_model !== undefined && typeof payload.use_model !== "boolean") ||
      (payload.allow_search !== undefined && typeof payload.allow_search !== "boolean")) return json({ error: "invalid_question" }, 400);
  try {
    return json(await answerWithIntelligence(env, question, evidenceSources(env),
      { useModel: payload.use_model === true, search: payload.allow_search === true }));
  } catch {
    return json({ error: "evidence_unavailable" }, 503);
  }
}

const evidenceSources = env => ({ official: () => officialState(env), market: () => marketState(env),
  history: () => marketHistory(env), prediction: async (target, days) => {
    if (![1,3,7,14,30].includes(days) || !["usd","usdt","gold-18k"].includes(target)) return {status:"unavailable",reason:"unsupported_forecast"};
    const q=forecastQuery(new URLSearchParams({target,horizon:days===1?"24h":days+"d"}));
    const response=await intelligenceRequest(env,"/lookup-prediction",q);
    if(!response.ok) throw Error("prediction_storage_unavailable");
    return response.json();
  } });
const isChatOrigin = (request, url) => request.headers.get("Origin") === url.origin &&
  request.headers.get("X-Ekai-Chat") === "1";
const intelligenceRoutes = {
  "/api/predictions": { read: "/prediction-ledger", write: "/update-prediction" },
  "/api/memory": { read: "/turns", write: "/clear-memory" },
  "/api/research": { read: "/reports" },
  "/api/forecasts": { read: "/forecasts" },
  "/api/profile": { read: "/profile", write: "/profile" },
  "/api/profile/scenario": { write: "/profile/scenario" },
  "/api/operations": { read: "/operations" },
  "/api/operations/proposal": { write: "/operations/proposal" },
};

async function researchResponse(request, url, env) {
  const json = (body, status = 200) => response(request, JSON.stringify(body), "application/json", { status });
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!isChatOrigin(request, url)) return json({ error: "same_origin_required" }, 403);
  if (!hasJson(request)) return json({ error: "json_required" }, 415);
  if ((await readJson(request))?.public_search_allowed !== true) return json({ error: "missing_consent" }, 400);
  try {
    return json(await runResearch(env, evidenceSources(env)));
  } catch {
    return json({ error: "research_unavailable" }, 503);
  }
}

async function intelligenceResponse(request, url, env) {
  const route = intelligenceRoutes[url.pathname];
  const write = request.method === "POST";
  const path = write ? route.write : route.read;
  const json = (body, status) => response(request, JSON.stringify(body), "application/json", { status });
  let payload;
  if (!path || (!write && request.method !== "GET" && request.method !== "HEAD")) {
    const allow = [route.read && "GET, HEAD", route.write && "POST"].filter(Boolean).join(", ");
    return response(request, "Method not allowed\n", "text/plain", { status: 405, Allow: allow });
  }
  if (write) {
    if (!isChatOrigin(request, url)) return json({ error: "same_origin_required" }, 403);
    if (path === "/clear-memory") payload = {};
    else {
      if (!hasJson(request)) return json({ error: "json_required" }, 415);
      payload = await readJson(request);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) return json({ error: "invalid_input" }, 400);
    }
  }
  try {
    const stored = await intelligenceRequest(env, path, payload);
    if (stored.body) return response(request, await stored.text(), "application/json", { status: stored.status });
  } catch {
    // Keep private storage failures out of responses and logs.
  }
  return json({ error: "intelligence_storage_unavailable" }, 503);
}

function response(request, body, mime, { status = 200, ...extra } = {}) {
  return new Response(request.method === "HEAD" ? null : body, {
    status,
    headers: {
      ...securityHeaders,
      "Content-Type": `${mime}; charset=utf-8`,
      "Cache-Control": "no-store",
      ...extra,
    },
  });
}

export default {
  async scheduled(controller, env) {
    if (controller.cron === marketCron) {
      const archive = marketArchive(env);
      if (!archive) throw new Error("Market archive binding missing");
      const result = await archive.fetch("https://market-quotes.invalid/collect", {
        method: "POST", headers: { "x-scheduled-at": String(controller.scheduledTime) },
      });
      if (!result.ok) throw new Error("Market updates could not be recorded");
      console.info("Market scheduled check", await result.json());
      const slot = new Date(controller.scheduledTime);
      if (env.INTELLIGENCE && slot.getUTCHours() % 6 === 0 && slot.getUTCMinutes() >= 10 && slot.getUTCMinutes() <= 12) {
        const target = ["usd","usdt","gold-18k"][slot.getUTCMinutes()-10];
        const update = await intelligenceRequest(env,"/scheduled-prediction",{target,scheduled_at:controller.scheduledTime});
        if (!update.ok) throw Error("prediction_update_failed");
      }
      if(slot.getUTCHours()===23 && slot.getUTCMinutes()>=50 && slot.getUTCMinutes()<=53) {
        await scheduledEvaluation(env,evidenceSources(env),async(path,input)=>{
          const result=await intelligenceRequest(env,path,input);
          if(!result.ok)throw Error("evaluation_storage_unavailable");
          return result.json();
        },controller.scheduledTime);
      }
      if (slot.getUTCHours() === 15 && slot.getUTCMinutes() === 45) {
        await scheduledIntelligence(env, evidenceSources(env), controller.scheduledTime);
      }
      return;
    }
    const archive = officialArchive(env);
    if (!archive) throw new Error("Official CPI archive binding missing");
    const result = await archive.fetch("https://official-cpi.invalid/collect", {
      method: "POST", headers: { "x-scheduled-at": String(controller.scheduledTime) },
    });
    if (!result.ok) throw new Error("Official CPI collector could not record the check");
    const attempt = await result.json();
    console.info("Official CPI scheduled check", attempt);
    if (attempt.status === "unavailable" && !["updated", "unchanged"].includes(attempt.republication?.status)) {
      throw new Error("Official CPI acquisition and republication check failed");
    }
  },

  async fetch(request, env, ctx) {
    const access = ctx?.access;
    const audience = env?.OWNER_ACCESS_AUDIENCE;
    const owner = env?.OWNER_ACCESS_EMAIL?.trim().toLowerCase();
    if (!audience || !owner || access?.aud !== audience) {
      return response(request, "Access required\n", "text/plain", { status: 403 });
    }
    let email;
    try {
      email = (await access.getIdentity())?.email;
    } catch {
      return response(request, "Access required\n", "text/plain", { status: 403 });
    }
    if (typeof email !== "string" || email.toLowerCase() !== owner) {
      return response(request, "Access required\n", "text/plain", { status: 403 });
    }
    const url = new URL(request.url);
    if(url.pathname==="/api/evaluation" && request.method==="GET"){
      const result=await intelligenceRequest(env,"/evaluation-results",{id:url.searchParams.get("case")});
      return response(request,await result.text(),"application/json",{status:result.status});
    }
    if (url.pathname === "/api/chat") {
      if (request.method === "POST") return chatResponse(request, url, env);
      return response(request, "Method not allowed\n", "text/plain", { status: 405, Allow: "POST" });
    }
    if (url.pathname === "/api/research/run") return researchResponse(request, url, env);
    if (Object.hasOwn(intelligenceRoutes, url.pathname)) return intelligenceResponse(request, url, env);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return response(request, "Method not allowed\n", "text/plain", { status: 405, Allow: "GET, HEAD" });
    }
    if (url.pathname === "/api/prediction" || url.pathname === "/api/macro-scenario") {
      let query;
      try {
        if (url.pathname === "/api/macro-scenario") return response(request,JSON.stringify(scenarioQuery(url.searchParams)),"application/json");
        query=forecastQuery(url.searchParams);
      } catch {return response(request,'{"error":"invalid_parameters"}',"application/json",{status:400});}
      if(query.status) return response(request,JSON.stringify(query),"application/json");
      try {
        const found=await intelligenceRequest(env,"/lookup-prediction",query);
        return response(request,await found.text(),"application/json",{status:found.status});
      } catch {return response(request,'{"error":"archive_unavailable"}',"application/json",{status:503});}
    }
    switch (url.pathname) {
      case "/":
      case "/fa": {
        const [official, markets, history] = await Promise.all([officialState(env), marketState(env), marketHistory(env)]);
        const lang = url.pathname === "/fa" ? "fa" : "en";
        const csp = securityHeaders["Content-Security-Policy"];
        return response(request, dashboard(lang, official, markets, history), "text/html", {
          "Content-Security-Policy": `${csp}; script-src 'self'; connect-src 'self'`,
        });
      }
      case "/chat":
      case "/en/chat": {
        const csp = securityHeaders["Content-Security-Policy"];
        return response(request, chatPage(url.pathname === "/chat" ? "fa" : "en", ownerInferenceEnabled(env), await marketState(env)), "text/html", {
          "Content-Security-Policy": `${csp}; script-src 'self'; connect-src 'self'`,
        });
      }
      case "/chat.js":
        return response(request, chatClient, "text/javascript");
      case "/owner":
      case "/en/owner": {
        const csp = securityHeaders["Content-Security-Policy"];
        return response(request, ownerPage(url.pathname === "/owner" ? "fa" : "en", ownerInferenceEnabled(env) ||
          env.AUTONOMOUS_RESEARCH_ENABLED === "1"), "text/html", {
          "Content-Security-Policy": `${csp}; script-src 'self'; connect-src 'self'`,
        });
      }
      case "/owner.js":
        return response(request, ownerClient, "text/javascript");
      case "/market-history.json": {
        const samples = await marketHistory(env);
        return response(request, JSON.stringify({ status: samples ? "available" : "unavailable", samples }),
          "application/json", { status: samples ? 200 : 503 });
      }
      case "/ui/markdown.js":
        return response(request, assets.markdown, "text/javascript");
      case "/ui/math.js":
        return response(request, assets.math, "text/javascript");
      case "/ui/vazirmatn.woff2":
        return response(request, Uint8Array.from(atob(assets.font), char => char.charCodeAt(0)), "font/woff2");
      case "/style.css":
        return response(request, style, "text/css");
      case "/healthz":
        return response(request, JSON.stringify({
          status: "ok",
          surface: "archive_pilot",
          upstream_probed: false,
          snapshot_retrieved_at: snapshot.retrieved_at,
        }), "application/json");
      case "/snapshot.json":
        return response(request, JSON.stringify(snapshot), "application/json");
      case "/official-cpi.json":
        return response(request, JSON.stringify(await officialState(env)), "application/json");
      case "/markets.json":
        return response(request, JSON.stringify(await marketState(env)), "application/json");
      case "/markets.js":
        return response(request, marketClient, "text/javascript");
      default:
        return response(request, "Not found\n", "text/plain", { status: 404 });
    }
  },
};
