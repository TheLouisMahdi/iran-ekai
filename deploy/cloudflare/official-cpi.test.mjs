import assert from "node:assert/strict";
import test from "node:test";
import { zipSync, strToU8 } from "fflate";
import { catalogUrl, collectOfficialCpi, discoverWorkbook, initialState, OfficialCpiArchive, parseWorkbook } from "./official-cpi.mjs";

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
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(state.get("state").latest, initialState.latest);
});
