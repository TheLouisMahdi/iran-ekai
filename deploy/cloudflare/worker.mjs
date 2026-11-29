import snapshot from "./snapshot.json" with { type: "json" };
import { initialState, OfficialCpiArchive } from "./official-cpi.mjs";
import { initialMarketState, instruments, MarketQuoteArchive } from "./market-quotes.mjs";
import { marketClient } from "./market-client.mjs";
import { answerQuestion, parseQuestion } from "./assistant.mjs";
import { chatClient } from "./chat-client.mjs";

export { OfficialCpiArchive, MarketQuoteArchive };

const officialArchive = env => env?.OFFICIAL_CPI?.getByName("national");
const marketArchive = env => env?.MARKET_QUOTES?.getByName("current");
const marketCron = "* * * * *";

const securityHeaders = {
  "Content-Security-Policy": "default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

const style = `
:root{color-scheme:light dark;font:100%/1.65 system-ui,sans-serif;--accent:#067968}
*{box-sizing:border-box}
body{margin:0;background:#f2f6f6;color:#153030}
main{max-width:58rem;margin:auto;padding:clamp(1.25rem,5vw,4rem)}
.masthead{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem}
h1{font-size:2.1rem;line-height:1.15;margin:.5rem 0;letter-spacing:-.05em}
h2{line-height:1.35;margin-block:0 .5rem}
a{color:var(--accent)}
a:focus-visible{outline:3px solid var(--accent);outline-offset:4px}
.tagline{margin-block:.25rem 1.4rem}
article{background:white;border:1px solid #a9c9c6;border-radius:1rem;padding:clamp(1rem,4vw,2rem)}
article+article{margin-block-start:1rem}
table{width:100%;border-collapse:collapse;text-align:start;font-variant-numeric:tabular-nums}
th,td{text-align:start;border-block-end:1px solid #b9d4d0;padding:.5rem}
.market-values{overflow-x:auto}
footer{margin-block-start:1rem}
.nav{display:flex;flex-wrap:wrap;gap:1rem}
.chat{max-width:48rem}
.chat h3{font-size:1rem;margin:0}
.chat label{display:block;margin-block-end:.4rem;font-weight:600}
.chat textarea{width:100%;padding:.75rem;resize:vertical;font:inherit;border:1px solid #638983;border-radius:.6rem}
.chat button{padding:.55rem .9rem;border:1px solid #638983;border-radius:.6rem;font:inherit;cursor:pointer}
.chat button[type=submit]{background:#086959;color:white}
.chat button:disabled{cursor:wait;opacity:.65}
.examples{display:flex;flex-wrap:wrap;gap:.45rem;margin-block:1rem}
#transcript{list-style:none;display:grid;gap:.65rem;padding:0}
#transcript>li{padding:.8rem 1rem;border:1px solid #638983;border-radius:.7rem;overflow-wrap:anywhere}
#transcript p{margin:0;white-space:pre-wrap}
#chat-status{min-height:1.65rem}
.chat-actions{margin-block-start:.5rem;display:flex;gap:1rem;align-items:center}
.chat-actions p{margin:0}
@media(prefers-color-scheme:dark){:root{--accent:#78e3c6}body{background:#122625;color:#e1f4ef}article{background:#193331;border-color:#5f8f87}th,td{border-color:#5f8f87}}
`;

const messages = {
  en: {
    direction: "ltr", switchUrl: "/fa", switchLanguage: "fa", switchLabel: "فارسی",
    title: "Iran’s annual consumer price inflation",
    scope: "Archived comparative data from the World Bank. This series provides international context.",
    year: "Year", value: "Annual inflation (%)", revision: "Dataset revision",
    retrieved: "Retrieved", source: "World Bank source", data: "Download JSON",
  },
  fa: {
    direction: "rtl", switchUrl: "/", switchLanguage: "en", switchLabel: "English",
    title: "تورم سالانه قیمت مصرف‌کننده در ایران",
    scope: "داده‌های آرشیوی بانک جهانی برای مقایسه بین‌المللی.",
    year: "سال میلادی", value: "تورم سالانه (درصد)", revision: "نسخه داده",
    retrieved: "زمان دریافت", source: "منبع بانک جهانی", data: "دریافت داده JSON",
  },
};

function escape(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function cpiRows(lang, observation) {
  const fa = lang === "fa";
  const labels = fa ? ["شاخص قیمت مصرف‌کننده", "تورم ماهانه (درصد)", "تورم نقطه‌به‌نقطه (درصد)", "تورم دوازده‌ماهه (درصد)"]
    : ["Consumer price index", "Monthly inflation (%)", "Year-on-year inflation (%)", "Twelve-month inflation (%)"];
  const values = [observation.index, observation.monthly_percent, observation.year_on_year_percent, observation.twelve_month_percent];
  return labels.map((label, i) => `<tr><th scope="row">${label}</th><td><bdi>${escape(Number(values[i]).toFixed(1))}</bdi></td></tr>`).join("");
}

function officialPanel(lang, { latest, last_attempt: attempt, republication }) {
  const fa = lang === "fa";
  const status = attempt?.status === "unavailable"
    ? (fa ? "آخرین دریافت ناموفق بود. آخرین دادهٔ تأییدشده نمایش داده می‌شود." : "The latest check failed. Showing the last verified release.")
    : attempt ? (fa ? "منبع رسمی بررسی شد." : "Official source checked.")
      : (fa ? "گزارش رسمی تأییدشده. نتیجهٔ نخستین بررسی زمان‌بندی‌شده هنوز ثبت نشده است."
        : "Verified official release. No scheduled check has been recorded yet.");
  return `<article aria-labelledby="official-title">
  <h2 id="official-title">${fa ? "شاخص ملی قیمت مصرف‌کننده | مرکز آمار ایران" : "National CPI | Statistical Center of Iran"}</h2>
  <p>${fa ? "کل خانوارهای کشور · ماه شمسی" : "All households nationwide · Solar Hijri month"}
  <bdi>${escape(latest.period)}</bdi> · ${fa ? "سال پایه" : "Base year"} <bdi>${latest.base_year}</bdi></p>
  <p>${status} ${attempt ? `<bdi>${escape(attempt.checked_at)}</bdi>` : ""}</p>
  <table><tbody>${cpiRows(lang, latest)}</tbody></table>
  <footer><a href="${escape(latest.source_url)}">${fa ? "سند اصلی مرکز آمار" : "Official SCI release"}</a> ·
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

function marketPanel(lang, { quotes, providers }) {
  const fa = lang === "fa";
  const format = new Intl.NumberFormat(lang, { maximumFractionDigits: 4 });
  const time = new Intl.DateTimeFormat(lang, { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "medium" });
  const labels = fa ? ["نماد", "قیمت", "واحد", "زمان منبع (تهران)", "تازگی"] : ["Instrument", "Price", "Unit", "Source time (Tehran)", "Freshness"];
  const freshness = quote => quote ? (quote.stale ? (fa ? "قدیمی" : "Stale") : (fa ? "تازه" : "Fresh")) : "—";
  const sourceStatus = name => providers[name]?.status === "available" ? (fa ? "دریافت شد" : "Received")
    : providers[name] ? (fa ? "آخرین دریافت ناموفق" : "Latest check failed") : (fa ? "در انتظار دریافت" : "Awaiting first check");
  const rows = Object.entries(instruments).map(([id, names]) => {
    const quote = quotes[id];
    const unit = id === "xau" ? (fa ? "دلار" : "USD") : (fa ? "تومان" : "Toman");
    return `<tr data-market-id="${id}"><th scope="row">${names[fa ? 1 : 0]}</th>
    <td><bdi data-value>${quote ? escape(format.format(quote.value)) : "—"}</bdi></td><td>${unit}</td>
    <td><bdi data-time>${quote ? escape(time.format(new Date(quote.publisher_updated_at))) : "—"}</bdi></td>
    <td data-status>${freshness(quote)}</td></tr>`;
  }).join("");
  return `<article id="market-quotes" aria-labelledby="market-title">
    <h2 id="market-title">${fa ? "قیمت‌های ارز و طلا" : "Currency and gold prices"}</h2>
    <p>${fa ? "برآورد بازار آزاد ایران هر ده دقیقه بررسی می‌شود. قیمت مرجع اونس جهانی هر دقیقه بررسی می‌شود."
      : "Iranian free-market estimates are checked every ten minutes. The global gold reference is checked every minute."}</p>
    <div class="market-values"><table><thead><tr>${labels.map(label => `<th scope="col">${label}</th>`).join("")}</tr></thead>
    <tbody>${rows}</tbody></table></div>
    <p role="status" data-refresh-status></p>
    <footer><a href="https://nerkhara.com">NerkhAra</a> <span data-provider-status="nerkhara">${sourceStatus("nerkhara")}</span> ·
    <a href="https://gold-api.com">Gold API</a> <span data-provider-status="gold-api.com">${sourceStatus("gold-api.com")}</span> ·
    <a href="/markets.json">${fa ? "داده‌ها و زمان دریافت" : "Data and timestamps"}</a></footer>
  </article>`;
}

function dashboard(lang, official, markets) {
  const m = messages[lang];
  const rows = snapshot.observations.map(({ year, value }) =>
    `<tr><th scope="row"><bdi>${escape(year)}</bdi></th><td><bdi>${escape(value ?? "—")}</bdi></td></tr>`
  ).join("");
  return `<!doctype html><html lang="${lang}" dir="${m.direction}"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>iran'eka'i | ${m.title}</title><link rel="stylesheet" href="/style.css">
  <script src="/markets.js" defer></script></head><body><main>
  <header class="masthead"><div><h1 lang="en" dir="ltr">iran'eka'i</h1>
  <p class="tagline" lang="en" dir="ltr">Intelligence Beyond Economics.</p></div>
  <nav class="nav"><a href="${lang === "fa" ? "/chat" : "/en/chat"}">${lang === "fa" ? "پرسش از دستیار" : "Ask the assistant"}</a>
  <a href="${m.switchUrl}" hreflang="${m.switchLanguage}" lang="${m.switchLanguage}">${m.switchLabel}</a></nav></header>
  ${marketPanel(lang, markets)}
  ${officialPanel(lang, official)}
  <article aria-labelledby="snapshot-title"><h2 id="snapshot-title">${m.title}</h2><p>${m.scope}</p>
  <p>${m.revision} <bdi>${escape(snapshot.revision)}</bdi> · ${m.retrieved}
  <bdi>${escape(snapshot.retrieved_at)}</bdi></p>
  <table><thead><tr><th scope="col">${m.year}</th><th scope="col">${m.value}</th></tr></thead>
  <tbody>${rows}</tbody></table>
  <footer><a href="${escape(snapshot.citation_url)}">${m.source}</a> ·
  <a href="${escape(snapshot.license_url)}">${escape(snapshot.license)}</a> ·
  <a href="/snapshot.json">${m.data}</a></footer>
  </article></main></body></html>`;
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

function chatPage(lang) {
  const fa = lang === "fa";
  const title = fa ? "دستیار اقتصادی" : "Economic assistant";
  const choices = fa
    ? ["دلار و تتر چندند؟", "آخرین تورم مرکز آمار چیست؟", "گزارش روزانه بازار", "۱۰۰۰۰ ریال چند تومان است؟"]
    : ["What are the USD and USDT prices?", "What is the latest SCI inflation?", "Daily market report", "10000 rials to tomans"];
  return `<!doctype html><html lang="${lang}" dir="${fa ? "rtl" : "ltr"}"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | iran'eka'i</title>
  <link rel="stylesheet" href="/style.css"><script src="/chat.js" defer></script></head><body><main class="chat">
  <header class="masthead"><h1>${title}</h1><nav class="nav">
  <a href="${fa ? "/fa" : "/"}">${fa ? "داشبورد" : "Dashboard"}</a>
  <a href="${fa ? "/en/chat" : "/chat"}" lang="${fa ? "en" : "fa"}">${fa ? "English" : "فارسی"}</a>
  </nav></header>
  <p>${fa ? "دربارهٔ قیمت‌ها، تورم، رویدادها و قدرت خرید بپرس. پاسخ‌ها از داده‌های ثبت‌شده و محاسبات مشخص می‌آیند."
    : "Ask about prices, inflation, events and purchasing power. Answers use recorded evidence and fixed calculations."}</p>
  <div class="examples">${choices.map(choice => `<button type="button" data-question>${escape(choice)}</button>`).join("")}</div>
  <ol id="transcript" role="log" aria-live="polite" aria-label="${fa ? "گفت‌وگو" : "Conversation"}"></ol>
  <form id="chat-form" method="post" action="/api/chat"><label for="question">${fa ? "سؤال شما" : "Your question"}</label>
  <textarea id="question" rows="3" maxlength="420" dir="auto" required></textarea>
  <div class="chat-actions"><button type="submit">${fa ? "ارسال" : "Send"}</button><p id="chat-status" role="status"></p></div></form>
  </main></body></html>`;
}

async function readChat(request) {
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
    return parseQuestion(JSON.parse(json));
  } catch {
    return null;
  }
}

async function chatResponse(request, url, env) {
  const json = (body, status = 200) => response(request, JSON.stringify(body), "application/json", { status });
  if (request.headers.get("Origin") !== url.origin || request.headers.get("X-Ekai-Chat") !== "1") {
    return json({ error: "same_origin_required" }, 403);
  }
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? "")) {
    return json({ error: "json_required" }, 415);
  }
  const question = await readChat(request);
  if (!question) return json({ error: "invalid_question" }, 400);
  try {
    return json(await answerQuestion(question, {
      official: () => officialState(env), market: () => marketState(env), history: () => marketHistory(env),
    }));
  } catch {
    return json({ error: "evidence_unavailable" }, 503);
  }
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
    if (url.pathname === "/api/chat") {
      if (request.method === "POST") return chatResponse(request, url, env);
      return response(request, "Method not allowed\n", "text/plain", { status: 405, Allow: "POST" });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return response(request, "Method not allowed\n", "text/plain", { status: 405, Allow: "GET, HEAD" });
    }
    switch (url.pathname) {
      case "/":
      case "/fa": {
        const [official, markets] = await Promise.all([officialState(env), marketState(env)]);
        const lang = url.pathname === "/fa" ? "fa" : "en";
        const csp = securityHeaders["Content-Security-Policy"];
        return response(request, dashboard(lang, official, markets), "text/html", {
          "Content-Security-Policy": `${csp}; script-src 'self'; connect-src 'self'`,
        });
      }
      case "/chat":
      case "/en/chat": {
        const csp = securityHeaders["Content-Security-Policy"];
        return response(request, chatPage(url.pathname === "/chat" ? "fa" : "en"), "text/html", {
          "Content-Security-Policy": `${csp}; script-src 'self'; connect-src 'self'`,
        });
      }
      case "/chat.js":
        return response(request, chatClient, "text/javascript");
      case "/market-history.json": {
        const samples = await marketHistory(env);
        return response(request, JSON.stringify({ status: samples ? "available" : "unavailable", samples }),
          "application/json", { status: samples ? 200 : 503 });
      }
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
