import { chatPage } from "../deploy/cloudflare/ui-chat.mjs";
import { publicChatClient } from "../deploy/cloudflare/chat-client.mjs";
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
import foodRelease from "../deploy/cloudflare/food-release.mjs";
import sectorRelease from "../deploy/cloudflare/sector-release.mjs";
import { categories } from "../deploy/cloudflare/sector-catalog.mjs";
import { powerPage, powerStyle } from "./power-page.mjs";

const output = resolve(process.argv[2] ?? "_public");
const guestApi = "https://iran-ekai-public-assistant.poimu80.workers.dev/api/chat";
const routes = {
  markets: { fa: ["./", "بازار"], en: ["en.html", "Markets"] },
  assistant: { fa: ["chat.html", "دستیار"], en: ["en-chat.html", "Assistant"] },
  power: {fa:["power.html","قدرت خرید"],en:["en-power.html","Calculator"]},
  data: { fa: ["data.html", "داده‌ها"], en: ["en-data.html", "Data"] },
};
const csp = "default-src 'none'; style-src 'self'; font-src 'self'; script-src 'self'; connect-src https://iran-ekai-public-assistant.poimu80.workers.dev; base-uri 'none'; form-action 'none'";

await mkdir(join(output, "ui"), { recursive: true });
for (const lang of ["fa", "en"]) {
  const fa = lang === "fa";
  const title = fa ? "نمای کلی بازار" : "Market overview";
  await writeFile(join(output,routes.power[lang][0]),shell(lang,"power",routes.power[lang][1],powerPage(lang),
    ["power-client.mjs"],{routes,stylesheet:"site.css",modules:true,csp}));
  const feeds = [
    ["markets.json",fa?"ارز، سکه و طلا":"Currencies, coins and gold"],
    ["market-history.json",fa?"نمونه‌های روزانهٔ بازار":"Daily market samples"],
    ["official-cpi.json",fa?"شاخص ملی و وضعیت دریافت":"National CPI and collection status"],
    ["api/economy",fa?"قیمت‌ها، تاریخچهٔ مقایسه و زمان دریافت":"Price observations, comparisons and capture times"],
  ];
  const pageTitle=fa?"داده‌ها و وضعیت پایش":"Data and collection status";
  const statusPanel=`<div class="page-heading"><h1>${pageTitle}</h1></div><article class="panel data-panel">
    <p data-economic-status role="status"></p>
    <table><thead><tr><th>${fa?"بازار":"Market"}</th><th>${fa?"فاصلهٔ بررسی":"Check interval"}</th><th>${fa?"آخرین بررسی به وقت تهران":"Last check (Tehran)"}</th></tr></thead><tbody>
    ${Object.entries({food:{fa:"خوراکی‌ها",en:"Groceries"},...categories}).map(([key,item])=>
      `<tr><th><a href="${routes.markets[lang][0]}#${key}">${item[lang]}</a></th><td>${({food:24,materials:4,housing:12,cars:4})[key].toLocaleString(lang)} ${fa?"ساعت":"h"}</td><td id="check-${key}">—</td></tr>`).join("")}
    </tbody></table>
    <p>${fa?"قیمت جهانی طلا هر دقیقه، نرخ‌های داخلی هر ده دقیقه و شاخص مصرف‌کننده هر شش ساعت بررسی می‌شوند. زمان بررسی با تاریخ مشاهده فرق دارد. قیمت خوراکی‌ها ماهانه است.":"World gold is checked every minute, domestic quotes every ten minutes and national CPI every six hours. Checks and publisher dates differ. Food prices are monthly."}</p>
    <h2>${fa?"دریافت دادهٔ عمومی":"Download public data"}</h2>
    <ul>${feeds.map(([path,label])=>`<li><a href="${new URL("/"+path,guestApi).href}">${label} (JSON)</a></li>`).join("")}</ul>
    </article>`;
  await writeFile(join(output,routes.data[lang][0]),shell(lang,"data",pageTitle,statusPanel,
    ["quotes.mjs"],{routes,stylesheet:"site.css",modules:true,csp}));
  const officialPanel = `<article class="panel data-panel" data-cpi>
    ${sectionHeading("official-title", fa ? "شاخص ملی قیمت مصرف‌کننده" : "National consumer price index", "markets")}
    <p>${fa ? "مرکز آمار ایران · ماه گزارش" : "Statistical Center of Iran · reporting month"} <bdi>${escape(official.period)}</bdi> · ${fa ? "سال پایه" : "Base year"} <bdi>${official.base_year}</bdi></p>
    <p data-cpi-status></p>
    <table><tbody>${cpiRows(lang, official)}</tbody></table>
    <footer class="source-links"><a href="${escape(official.source_url)}">${fa ? "سند اصلی مرکز آمار" : "Original SCI release"}</a></footer></article>`;
  await writeFile(join(output, fa ? "chat.html" : "en-chat.html"), chatPage(lang, false, initialMarketState, {
    endpoint: guestApi, routes, stylesheet: "site.css", csp, modules: ["quotes.mjs"],
    scripts: ["ui/markdown.js", "ui/math.js", "chat.js", "quotes.mjs"],
    quoteUrl: new URL("/markets.json",guestApi).href,
  }));
  const market = marketPanel(lang, initialMarketState, { quoteUrl: new URL("/markets.json",guestApi).href });
  const content = `<div class="page-heading"><h1>${title}</h1></div><div class="dashboard-layout">${market}
    <div class="data-stack">${officialPanel}${referenceHistory(lang,"snapshot.json")}${oilHistory(lang)}</div></div>`;
  await writeFile(join(output, fa ? "index.html" : "en.html"), shell(lang, "markets", title, content,
    ["quotes.mjs"], { routes, stylesheet: "site.css", modules: true, csp }));
}
const project = fileURLToPath(new URL("../deploy/cloudflare/", import.meta.url));
await Promise.all([
  writeFile(join(output,"chat.js"),publicChatClient),
  writeFile(join(output,"ui","markdown.js"),assets.markdown),
  writeFile(join(output,"ui","math.js"),assets.math),
  ...["katex-LICENSE","markdown-it-LICENSE"].map(file => copyFile(join(project,"ui-vendor",file),join(output,"ui",file))),
  copyFile(new URL("./quotes.mjs", import.meta.url), join(output, "quotes.mjs")),
  copyFile(new URL("./live.mjs", import.meta.url), join(output, "live.mjs")),
  copyFile(new URL("./power-client.mjs", import.meta.url), join(output, "power-client.mjs")),
  // Plain ES module for browsers without JSON import attributes.
  writeFile(join(output,"food-release.mjs"),"export default "+JSON.stringify(foodRelease)+";\n"),
  writeFile(join(output,"sector-release.mjs"),"export default "+JSON.stringify(sectorRelease)+";\n"),
  ...["market-data.mjs","market-client.mjs","snapshot.json","food-catalog.mjs","food.mjs","power.mjs","power-index.mjs",
    "persian.mjs","sector-catalog.mjs","sectors.mjs","ui-sectors.mjs","ui-food.mjs","ui-table.mjs",
    "ui-chart.mjs","ui-cpi-rows.mjs"].map(file => copyFile(join(project,file),join(output,file))),
  copyFile(join(project,"ui-vendor","vazirmatn-OFL.txt"),join(output,"ui","vazirmatn-OFL.txt")),
  writeFile(join(output,"ui","vazirmatn.woff2"),Buffer.from(assets.font,"base64")),
  writeFile(join(output,"site.css"),style.replace('url("/ui/vazirmatn.woff2")','url("./ui/vazirmatn.woff2")')+powerStyle),
]);
