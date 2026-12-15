import { unzipSync } from "fflate";
import seed from "./official-seed.json" with { type: "json" };
import { collectMehrCpi } from "./mehr-cpi.mjs";
import { months, normalize, persianPeriod } from "./persian.mjs";
import { download, failureCode, sha256 } from "./retrieval.mjs";

const origin = "https://amar.org.ir";
export const catalogUrl = origin + "/prices";
const alternateCatalogUrl = "https://www.amar.org.ir/prices";
const nationalWorkbook = /href=["'](\/Portals\/0\/Statistics\/ts_national_(1[34]\d{2})(0[1-9]|1[0-2])-(1[34]\d{12})\.xlsx)["']/gi;
const sheets = [
  ["index", "xl/worksheets/sheet3.xml", /شاخص قیمت مصرف کننده.*سال پایه 100\s*=\s*1400/],
  ["monthly_percent", "xl/worksheets/sheet4.xml", /درصد تغییر ماهانه شاخص قیمت مصرف کننده/],
  ["year_on_year_percent", "xl/worksheets/sheet5.xml", /نسبت به ماه مشابه سال قبل/],
  ["twelve_month_percent", "xl/worksheets/sheet6.xml", /در 12 ماه.*دوره مشابه سال قبل/],
];
const sharedPath = "xl/sharedStrings.xml";
const allowedFiles = new Map([[sharedPath, 100_000], ...sheets.map(([, path]) => [path, 850_000])]);
const decoder = new TextDecoder("utf-8", { fatal: true });
export const initialState = { latest: seed, last_attempt: null };

export function discoverWorkbook(html, now) {
  const currentPeriod = persianPeriod(now);
  const links = Array.from(html.matchAll(nationalWorkbook), ([, path, year, month, version]) => ({
    source_url: origin + path, period: year + "-" + month, version,
  })).filter(({ period }) => period < currentPeriod);
  links.sort((a, b) => b.period.localeCompare(a.period) || b.version.localeCompare(a.version));
  if (!links.length) throw new Error("national_workbook_not_found");
  return links[0];
}

function xmlText(bytes) {
  const xml = decoder.decode(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("unsupported_workbook_xml");
  return xml;
}

function cellMap(xml, row, strings) {
  const match = xml.match(new RegExp(`<row\\b[^>]*\\br="${row}"[^>]*>([\\s\\S]*?)<\\/row>`));
  if (!match) throw new Error("missing_workbook_row");
  const cells = new Map();
  for (const [, attrs, body] of match[1].matchAll(/<c\b([^>]*?)(?<!\/)>([\s\S]*?)<\/c>/g)) {
    const column = attrs.match(/\br="([A-Z]{1,3})\d+"/)?.[1];
    const value = body.match(/<v>([^<]{1,64})<\/v>/)?.[1];
    if (!column || value === undefined) continue;
    const type = attrs.match(/\bt="([^"]+)"/)?.[1] ?? "n";
    const decoded = type === "s" ? strings[Number(value)] : type === "n" ? value : undefined;
    if (decoded !== undefined) {
      const position = [...column].reduce((n, char) => n * 26 + char.charCodeAt(0) - 64, 0);
      cells.set(position, { value: normalize(decoded), type });
    }
  }
  return cells;
}

export function parseWorkbook(bytes, period) {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 3 || bytes[3] !== 4) {
    throw new Error("workbook_not_xlsx");
  }
  const files = unzipSync(bytes, { filter: file => allowedFiles.has(file.name) && file.originalSize <= allowedFiles.get(file.name) });
  const [year, month] = period.split("-");
  const strings = Array.from(xmlText(files[sharedPath]).matchAll(/<si>([\s\S]*?)<\/si>/g),
    ([, item]) => Array.from(item.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g), m => m[1]).join(""));
  const result = {};
  for (const [metric, path, title] of sheets) {
    const xml = xmlText(files[path]);
    if (!title.test(cellMap(xml, 1, strings).get(1)?.value ?? "")) throw new Error("unexpected_workbook_title");
    const yearColumns = [...cellMap(xml, 2, strings)].filter(([, cell]) => cell.value === year);
    if (yearColumns.length !== 1) throw new Error("unexpected_workbook_year");
    const column = yearColumns[0][0] + Number(month) - 1;
    if (cellMap(xml, 3, strings).get(column)?.value !== months[Number(month) - 1]) {
      throw new Error("unexpected_workbook_month");
    }
    const row = cellMap(xml, 4, strings);
    const cell = row.get(column);
    if (row.get(1)?.value !== "شاخص کل" || cell?.type !== "n" ||
        !/^-?\d{1,7}(?:\.\d{1,20})?$/.test(cell.value)) throw new Error("invalid_national_value");
    const value = Number(cell.value);
    if (metric === "index" ? value <= 0 : value <= -100) throw new Error("invalid_national_value");
    result[metric] = cell.value;
  }
  return result;
}

export async function collectOfficialCpi(now, downloadSource = download) {
  let stage = "catalog";
  try {
    const readCatalog = url => downloadSource(url, 1_200_000, 40_000, /^text\/html\b/i);
    let sourceCatalog = catalogUrl;
    let catalog;
    try {
      catalog = await readCatalog(sourceCatalog);
    } catch (error) {
      if (!/^unexpected_origin_response_52[56]$/.test(error?.message ?? "")) throw error;
      sourceCatalog = alternateCatalogUrl;
      try {
        catalog = await readCatalog(sourceCatalog);
      } catch (alternateError) {
        if (/^unexpected_origin_response_52[56]$/.test(alternateError?.message ?? "")) {
          return { stage, failure: "both_official_hosts_tls", primary: failureCode(error),
            alternate: failureCode(alternateError) };
        }
        throw alternateError;
      }
    }
    const release = discoverWorkbook(decoder.decode(catalog), now);
    if (sourceCatalog === alternateCatalogUrl) {
      release.source_url = new URL(new URL(release.source_url).pathname, sourceCatalog).href;
    }
    stage = "workbook";
    const bytes = await downloadSource(release.source_url, 2_000_000, 110_000,
      /^application\/(?:vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|octet-stream|zip)\b/i);
    stage = "validation";
    const values = parseWorkbook(bytes, release.period);
    return { latest: {
      ...release, ...values, calendar: "solar-hijri", base_year: 1400, scope: "national_households",
      catalog_url: sourceCatalog, payload_sha256: await sha256(bytes), retrieved_at: new Date().toISOString(),
      verification: "validated_official_workbook",
    } };
  } catch (error) {
    return { stage, failure: failureCode(error) };
  }
}

export class OfficialCpiArchive {
  constructor(ctx) {
    this.storage = ctx.storage;
    this.running = null;
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (request.method === "GET" && path === "/state") {
      return Response.json(await this.storage.get("state") ?? initialState);
    }
    if (request.method !== "POST" || path !== "/collect") return new Response(null, { status: 404 });
    const slot = Number(request.headers.get("x-scheduled-at"));
    if (!Number.isSafeInteger(slot) || slot <= 0) return new Response(null, { status: 400 });
    if (!this.running) this.running = this.refresh(slot).finally(() => { this.running = null; });
    return Response.json(await this.running);
  }

  async refresh(slot) {
    const previous = await this.storage.get("state") ?? initialState;
    if (previous.last_attempt?.slot >= slot) return previous.last_attempt;
    const result = await collectOfficialCpi(new Date(slot));
    const attempt = { slot, checked_at: new Date().toISOString() };
    const next = { ...previous, last_attempt: attempt };
    const records = { state: next };
    const latest = result.latest;
    const previousVersion = previous.latest.version ?? "";
    const notOlder = latest && (latest.period > previous.latest.period ||
      (latest.period === previous.latest.period && latest.version >= previousVersion));
    if (notOlder) {
      const current = result.latest.payload_sha256 === previous.latest.payload_sha256;
      attempt.status = current ? "unchanged" : "updated";
      if (!current) {
        next.latest = result.latest;
        const captureKey = `capture:${result.latest.payload_sha256}`;
        if (!await this.storage.get(captureKey)) records[captureKey] = result.latest;
      }
    } else {
      attempt.status = "unavailable";
      attempt.stage = result.stage ?? "validation";
      attempt.reason = result.failure ?? "source_version_regressed";
      if (result.primary && result.alternate) {
        attempt.primary = result.primary;
        attempt.alternate = result.alternate;
      }
      const republication = await collectMehrCpi(new Date(slot), previous.republication?.source_url);
      const prior = previous.republication;
      const newer = republication.latest;
      attempt.republication = { status: "unavailable", checked_at: new Date().toISOString(),
        ...(republication.feed_error && { feed_error: republication.feed_error }) };
      if (!newer) {
        attempt.republication.reason = republication.reason;
      } else if (newer.period < previous.latest.period || (prior && (newer.period < prior.period ||
          (newer.period === prior.period && newer.publisher_modified_at < prior.publisher_modified_at)))) {
        attempt.republication.reason = "mehr_release_regressed";
      } else if (newer.period === previous.latest.period && sheets.some(([metric]) =>
          Number(newer[metric]).toFixed(1) !== Number(previous.latest[metric]).toFixed(1))) {
        attempt.republication.reason = "mehr_differs_from_verified_official_release";
      } else {
        const unchanged = newer.payload_sha256 === prior?.payload_sha256;
        attempt.republication.status = unchanged ? "unchanged" : "updated";
        attempt.republication.period = newer.period;
        if (!unchanged) {
          next.republication = newer;
          const key = `republication:${newer.payload_sha256}`;
          if (!await this.storage.get(key)) records[key] = newer;
        }
      }
    }
    // Retain each accepted month for real-payment calculations, including
    // a previous latest-only deployment's last month. Prefer original releases.
    next.powerHistory={...previous.powerHistory};
    for (const row of [previous.republication,previous.latest,next.republication,next.latest]) {
      if (!row || (row.verification==="attributed_republication" &&
          next.powerHistory[row.period]?.base_year===1400)) continue;
      const {period,index,scope,source_url,verification,base_year,retrieved_at,payload_sha256}=row;
      next.powerHistory[period]={period,index,scope,source_url,verification,base_year,retrieved_at,payload_sha256};
    }
    await this.storage.put(records);
    return attempt;
  }
}
