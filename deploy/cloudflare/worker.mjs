import snapshot from "./snapshot.json" with { type: "json" };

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
table{width:100%;border-collapse:collapse;text-align:start;font-variant-numeric:tabular-nums}
th,td{text-align:start;border-block-end:1px solid #b9d4d0;padding:.5rem}
footer{margin-block-start:1rem}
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

function dashboard(lang) {
  const m = messages[lang];
  const rows = snapshot.observations.map(({ year, value }) =>
    `<tr><th scope="row"><bdi>${escape(year)}</bdi></th><td><bdi>${escape(value ?? "—")}</bdi></td></tr>`
  ).join("");
  return `<!doctype html><html lang="${lang}" dir="${m.direction}"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>iran'eka'i | ${m.title}</title><link rel="stylesheet" href="/style.css"></head><body><main>
  <header class="masthead"><div><h1 lang="en" dir="ltr">iran'eka'i</h1>
  <p class="tagline" lang="en" dir="ltr">Intelligence Beyond Economics.</p></div>
  <a href="${m.switchUrl}" hreflang="${m.switchLanguage}" lang="${m.switchLanguage}">${m.switchLabel}</a></header>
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
    if (request.method !== "GET" && request.method !== "HEAD") {
      return response(request, "Method not allowed\n", "text/plain", { status: 405, Allow: "GET, HEAD" });
    }
    switch (new URL(request.url).pathname) {
      case "/":
        return response(request, dashboard("en"), "text/html");
      case "/fa":
        return response(request, dashboard("fa"), "text/html");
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
      default:
        return response(request, "Not found\n", "text/plain", { status: 404 });
    }
  },
};
