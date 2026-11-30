import { mkdir, writeFile, copyFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { initialMarketState } from "../deploy/cloudflare/market-data.mjs";
import { marketPanel, oilHistory, referenceHistory } from "../deploy/cloudflare/ui-market.mjs";
import { cpiRows } from "../deploy/cloudflare/ui-cpi-rows.mjs";
import { shell, escape, sectionHeading } from "../deploy/cloudflare/ui-shell.mjs";
import { style } from "../deploy/cloudflare/ui-style.mjs";
import assets from "../deploy/cloudflare/ui-vendor/assets.json" with { type: "json" };
import official from "../deploy/cloudflare/official-seed.json" with { type: "json" };

const output = resolve(process.argv[2] ?? "_public");
const backend = "https://iran-ekai-archive-pilot.poimu80.workers.dev";
const routes = {
  markets: { fa: ["./", "بازار"], en: ["en.html", "Markets"] },
  assistant: { fa: [backend + "/chat", "دستیار مالک"], en: [backend + "/en/chat", "Owner assistant"] },
  workspace: { fa: [backend + "/owner", "فضای مالک"], en: [backend + "/en/owner", "Owner workspace"] },
};
const csp = "default-src 'none'; style-src 'self'; font-src 'self'; script-src 'self'; connect-src https://nerkhara.com https://api.gold-api.com; base-uri 'none'; form-action 'none'";

await mkdir(join(output, "ui"), { recursive: true });
for (const lang of ["fa", "en"]) {
  const fa = lang === "fa";
  const title = fa ? "نمای کلی بازار" : "Market overview";
  const officialPanel = `<article class="panel data-panel">
    ${sectionHeading("official-title", fa ? "شاخص ملی قیمت مصرف‌کننده" : "National consumer price index", "markets")}
    <p>${fa ? "مرکز آمار ایران · ماه گزارش" : "Statistical Center of Iran · reporting month"} <bdi>${escape(official.period)}</bdi> · ${fa ? "سال پایه" : "Base year"} <bdi>${official.base_year}</bdi></p>
    <table><tbody>${cpiRows(lang, official)}</tbody></table>
    <footer class="source-links"><a href="${escape(official.source_url)}">${fa ? "سند اصلی مرکز آمار" : "Original SCI release"}</a></footer></article>`;
  const market = marketPanel(lang, initialMarketState, { quoteUrl: "https://nerkhara.com/api/v1/latest.json" });
  const content = `<div class="page-heading"><h1>${title}</h1></div><div class="dashboard-layout">${market}
    <div class="data-stack">${officialPanel}${referenceHistory(lang,"snapshot.json")}${oilHistory(lang)}</div></div>`;
  await writeFile(join(output, fa ? "index.html" : "en.html"), shell(lang, "markets", title, content,
    ["quotes.mjs"], { routes, stylesheet: "site.css", modules: true, csp }));
}
const project = fileURLToPath(new URL("../deploy/cloudflare/", import.meta.url));
await Promise.all([
  copyFile(new URL("./quotes.mjs", import.meta.url), join(output, "quotes.mjs")),
  ...["market-data.mjs","market-client.mjs","snapshot.json"].map(file => copyFile(join(project,file),join(output,file))),
  copyFile(join(project,"ui-vendor","vazirmatn-OFL.txt"),join(output,"ui","vazirmatn-OFL.txt")),
  writeFile(join(output,"ui","vazirmatn.woff2"),Buffer.from(assets.font,"base64")),
  writeFile(join(output,"site.css"),style.replace('url("/ui/vazirmatn.woff2")','url("./ui/vazirmatn.woff2")')),
]);
