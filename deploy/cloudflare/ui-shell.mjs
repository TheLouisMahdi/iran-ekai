const paths = {
  markets: '<path d="M3 3v18h18M6 15l5-5 4 3 5-7M16 6h4v4"/>',
  assistant: '<path d="M20 11.5a8 8 0 0 1-8 7.5 9 9 0 0 1-3-.5L4 21l1.4-4.7A7.3 7.3 0 0 1 4 12a8 8 0 0 1 8-8 8 8 0 0 1 4 1"/><path d="M19 2v6m-3-3h6M8 12h8"/>',
  workspace: '<rect x="3" y="6" width="18" height="15" rx="2"/><path d="M8 6V3h8v3M3 12h18m-11 0v2h4v-2"/>',
  usd: '<path d="M12 2v20m5-15.5h-7a3 3 0 1 0 0 6h4a3 3 0 1 1 0 6H6"/>',
  eur: '<path d="M18 5a7 7 0 1 0 0 14M4 10h11M4 14h10"/>',
  usdt: '<path d="M6 6h12M12 6v14"/><ellipse cx="12" cy="11" rx="8" ry="2.4"/>',
  gold: '<path d="M9 5h6l2 6H7l2-6ZM4 13h6l2 6H2l2-6Zm10 0h6l2 6H12l2-6Z"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="17" r="2" fill="currentColor"/>',
  send: '<path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/>',
  user: '<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2 6m2-12v6h-6"/>',
  link: '<path d="M15 4h5v5m0-5-8 8M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
};

export const escape = value => String(value).replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);

export const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;

const pages = {
  markets: { en: ["/", "Markets"], fa: ["/fa", "بازار"] },
  assistant: { en: ["/en/chat", "Assistant"], fa: ["/chat", "دستیار"] },
  workspace: { en: ["/en/owner", "Workspace"], fa: ["/owner", "فضای کار"] },
};

export function shell(lang, current, title, content, scripts = [], { routes = pages, stylesheet = "/style.css", modules = false, csp } = {}) {
  const fa = lang === "fa";
  const other = fa ? "en" : "fa";
  return `<!doctype html><html lang="${lang}" dir="${fa ? "rtl" : "ltr"}"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    ${csp ? `<meta http-equiv="Content-Security-Policy" content="${escape(csp)}">` : ""}
    <meta name="theme-color" content="#273A45"><title>${escape(title)} | iran'eka'i</title>
    <link rel="stylesheet" href="${escape(stylesheet)}">
    ${scripts.map(path => `<script src="${path}"${(modules === true || (Array.isArray(modules) && modules.includes(path))) ? ' type="module"' : " defer"}></script>`).join("")}
    </head><body><a class="skip" href="#main">${fa ? "رفتن به محتوا" : "Skip to content"}</a>
    <header class="site-header"><div class="header-inner">
      <a class="brand" href="${routes.markets[lang][0]}" lang="en" dir="ltr">iran'eka'i</a>
      <nav class="site-nav" aria-label="${fa ? "ناوبری اصلی" : "Main navigation"}">
      ${Object.entries(routes).map(([key, routes]) => `<a href="${routes[lang][0]}"${key === current ? ' aria-current="page"' : ""}>${icon(key)}<span>${routes[lang][1]}</span></a>`).join("")}</nav>
      <a class="language" href="${routes[current][other][0]}" hreflang="${other}" lang="${other}" dir="${fa ? "ltr" : "rtl"}">${fa ? "English" : "فارسی"}</a>
    </div></header><main id="main" class="app ${current}-page">${content}</main></body></html>`;
}

export function tableRegion(label, body, classes = "") {
  return `<div class="market-values ${classes}" role="region" tabindex="0" aria-label="${escape(label)}">${body}</div>`;
}

export function sectionHeading(id, title, symbol, action = "") {
  return `<div class="panel-heading"><h2 id="${id}"><span class="tile small">${icon(symbol)}</span>${title}</h2>${action}</div>`;
}
