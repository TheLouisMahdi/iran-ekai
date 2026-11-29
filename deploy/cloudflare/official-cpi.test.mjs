import assert from "node:assert/strict";
import test from "node:test";
import { zipSync, strToU8 } from "fflate";
import { catalogUrl, collectOfficialCpi, discoverWorkbook, initialState, OfficialCpiArchive, parseWorkbook } from "./official-cpi.mjs";
import { candidateArticles, mehrFeed, parseMehrCpi } from "./mehr-cpi.mjs";

const current = new Date("2026-11-29T15:00:00Z");
const link = "/Portals/0/Statistics/ts_national_140507-14050813162616.xlsx";
const catalog = `<a href="${link}">download</a>`;
const titles = [
  "شاخص قیمت مصرف کننده خانوارهای کشور برمبنای سال پایه 100=1400",
  "درصد تغییر ماهانه شاخص قیمت مصرف کننده",
  "نسبت به ماه مشابه سال قبل",
  "در 12 ماه نسبت به دوره مشابه سال قبل",
];
const values = ["761.8", "4.4", "88.7", "76.8"];
const metrics = { index: values[0], monthly_percent: values[1], year_on_year_percent: values[2], twelve_month_percent: values[3] };

function workbook(numbers = values) {
  const strings = [...titles, "مهر", "شاخص كل"].map(value => `<si><t>${value}</t></si>`).join("");
  const files = { "xl/sharedStrings.xml": strToU8(`<sst>${strings}</sst>`) };
  numbers.forEach((value, i) => {
    files[`xl/worksheets/sheet${i + 3}.xml`] = strToU8(`<sheetData>
      <row r="1"><c r="A1" t="s"><v>${i}</v></c></row>
      <row r="2"><c r="B2"><v>1405</v></c></row>
      <row r="3"><c r="H3" t="s"><v>4</v></c></row>
      <row r="4"><c r="A4" t="s"><v>5</v></c><c r="G4"/><c r="H4"><v>${value}</v></c></row>
    </sheetData>`);
  });
  return zipSync(files);
}

test("catalog chooses official national links by completed month and publisher version", () => {
  const future = '<a href="/Portals/0/Statistics/ts_national_140509-14050916162616.xlsx">';
  const foreign = `<a href="https://other.invalid${link}">`;
  const older = catalog.replace("14050813", "14050811");
  assert.deepEqual(discoverWorkbook(future + foreign + older + catalog, current), {
    source_url: "https://amar.org.ir" + link, period: "1405-07", version: "14050813162616",
  });
  assert.throws(() => discoverWorkbook(foreign, current), /national_workbook_not_found/);
});

test("four nationwide workbook metrics require the reviewed period and layout", () => {
  assert.deepEqual(parseWorkbook(workbook(), "1405-07"), metrics);
  assert.throws(() => parseWorkbook(workbook(), "1405-08"), /unexpected_workbook_month/);
  assert.throws(() => parseWorkbook(workbook(["0", "4.4", "88.7", "76.8"]), "1405-07"), /invalid_national_value/);
});

test("collection retains source identity and a digest, and records the failing stage", async () => {
  const result = await collectOfficialCpi(current, async url => url === catalogUrl ? strToU8(catalog) : workbook());
  assert.equal(result.latest.source_url, "https://amar.org.ir" + link);
  assert.match(result.latest.payload_sha256, /^[0-9a-f]{64}$/);
  assert.equal(result.latest.base_year, 1400);
  assert.equal(result.latest.index, metrics.index);
  const failed = await collectOfficialCpi(current, async () => strToU8("<html/>"));
  assert.deepEqual(failed, { stage: "catalog", failure: "national_workbook_not_found" });
});

test("a TLS failure can use only the official HTTPS alternate; access denials are not retried", async () => {
  const visited = [];
  const result = await collectOfficialCpi(current, async url => {
    visited.push(url);
    if (url === catalogUrl) throw new Error("unexpected_origin_response_525");
    return url.endsWith("/prices") ? strToU8(catalog) : workbook();
  });
  assert.equal(result.latest.catalog_url, "https://www.amar.org.ir/prices");
  assert.equal(result.latest.source_url, "https://www.amar.org.ir" + link);
  assert.equal(visited.length, 3);
  const denied = [];
  await collectOfficialCpi(current, async url => {
    denied.push(url);
    throw new Error("unexpected_origin_response_403");
  });
  assert.deepEqual(denied, [catalogUrl]);
});

test("storage retains last official values and skips a repeated scheduled slot", async t => {
  const state = new Map();
  const storage = {
    get: async key => state.get(key),
    put: async values => Object.entries(values).forEach(([key, value]) => state.set(key, value)),
  };
  const archive = new OfficialCpiArchive({ storage });
  const send = () => archive.fetch(new Request("https://collector.invalid/collect", {
    method: "POST", headers: { "x-scheduled-at": String(current.getTime()) },
  }));
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("", { status: 503 }));
  const first = await (await send()).json();
  assert.equal(first.status, "unavailable");
  assert.equal(first.reason, "unexpected_origin_response_503");
  assert.deepEqual(await (await send()).json(), first);
  assert.equal(fetch.mock.callCount(), 3);
  assert.equal(first.republication.status, "unavailable");
  assert.deepEqual(state.get("state").latest, initialState.latest);
});

const mehrUrl = "https://www.mehrnews.com/news/7027580/iran-cpi";
const publisherDate = "2026-11-29T11:00:00Z";
const mehrArticle = `<link rel="canonical" href="${mehrUrl}">
  <meta property="article:published_time" content="${publisherDate}">
  <div itemprop="articleBody"><p>به گزارش خبرگزاری مهر، مرکز آمار ایران شاخص قیمت در آبان ماه ۱۴۰۵ را اعلام کرد که بر این اساس شاخص قیمت مصرف‌کننده خانوارهای کشور به عدد ۷۴۶٫۴ رسیده است که نسبت به ماه قبل ۲٫۰ درصد کاهش، نسبت به ماه مشابه سال قبل ۸۰.۱ درصد افزایش و در ۱۲ ماهه منتهی به ماه جاری نسبت به دوره مشابه سال قبل ۷۷.۴ درصد افزایش داشته است.</p></div>`;
const rssItem = (title, link, description = "مرکز آمار ایران") => `<item><title>${title}</title>
  <link>${link}</link><description>${description}</description><pubDate>${publisherDate}</pubDate></item>`;
const mehrRss = `<rss><channel>${rssItem("تورم سالانه آبان‌ماه", mehrUrl)}
  ${rssItem("تورم آبان ماه", "https://www.mehrnews.com/news/7027581/cbi", "بانک مرکزی")}
  ${rssItem("تورم سالانه آبان‌ماه", "https://foreign.example/news/7027582/cpi")}</channel></rss>`;

test("Mehr fallback validates attribution, figures, period and exact source link", () => {
  assert.deepEqual(candidateArticles(mehrRss, current), [mehrUrl]);
  const record = parseMehrCpi(mehrArticle, mehrUrl, current);
  assert.equal(record.verification, "attributed_republication");
  assert.equal(record.period, "1405-08");
  assert.equal(record.monthly_percent, "-2.0");
  assert.throws(() => parseMehrCpi(mehrArticle.replace("مرکز آمار ایران", "بانک مرکزی"), mehrUrl, current),
    /mehr_no_national_cpi_quote/);
  assert.throws(() => parseMehrCpi(mehrArticle, mehrUrl + "-other", current), /mehr_canonical_mismatch/);
  assert.throws(() => parseMehrCpi(mehrArticle.replace("آبان ماه", "آذر ماه"), mehrUrl, current), /mehr_period_not_complete/);
});

test("scheduled origin failure records a newer Mehr period separately from the official release", async t => {
  const records = new Map();
  const storage = { get: async key => records.get(key),
    put: async values => Object.entries(values).forEach(([key, value]) => records.set(key, value)) };
  const archive = new OfficialCpiArchive({ storage });
  t.mock.method(globalThis, "fetch", async url => {
    if (url === catalogUrl) return new Response("", { status: 526 });
    if (url === mehrFeed) return new Response(mehrRss, { headers: { "content-type": "application/rss+xml" } });
    if (url === mehrUrl) return new Response(mehrArticle, { headers: { "content-type": "text/html" } });
    return new Response("", { status: 525 });
  });
  const attempt = await archive.refresh(current.getTime());
  const latest = records.get("state");
  assert.equal(attempt.reason, "both_official_hosts_tls");
  assert.equal(attempt.republication.status, "updated");
  assert.equal(attempt.republication.period, "1405-08");
  assert.deepEqual(latest.latest, initialState.latest);
  assert.match(latest.republication.payload_sha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(records.get(`republication:${latest.republication.payload_sha256}`), latest.republication);
});
