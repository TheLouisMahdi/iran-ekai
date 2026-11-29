import { download, failureCode, sha256 } from "./retrieval.mjs";
import { months, normalize, persianPeriod } from "./persian.mjs";

const origin = "https://www.mehrnews.com";
export const mehrFeed = `${origin}/rss?${new URLSearchParams({ kw: "مرکز آمار ایران" })}`;
const reviewedArticle = new URL("/news/6992806/نرخ-تورم-سالانه-مهرماه-به-۷۶-۸-درصد-رسید", origin).href;
const decoder = new TextDecoder("utf-8", { fatal: true });
const html = /^text\/html\b/i;
const rss = /^(?:application\/(?:rss\+xml|xml)|text\/xml)\b/i;
const headline = /(?:تورم (?:سالانه|ماهانه|نقطه ای)|تورم \S+\s*ماه|شاخص قیمت مصرف کننده)/;
const national = /مرکز آمار ایران شاخص قیمت در (\S+) ماه (1[34]\d{2}) را اعلام کرد که بر این اساس شاخص قیمت مصرف کننده خانوارهای کشور به عدد ([\d.]{1,12}) رسیده است که نسبت به ماه قبل ([\d.]{1,12}) درصد (افزایش|کاهش)، نسبت به ماه مشابه سال قبل ([\d.]{1,12}) درصد (افزایش|کاهش) و در (?:12|دوازده) ماهه منتهی به ماه جاری نسبت به دوره مشابه سال قبل ([\d.]{1,12}) درصد (افزایش|کاهش)/;

function newsUrl(value) {
  const url = URL.canParse(value) ? new URL(value) : null;
  return url?.origin === origin && !url.username && !url.password && !url.search && !url.hash &&
    /^\/news\/\d{5,12}\/[\w%-]{1,750}$/.test(url.pathname) ? url.href : null;
}

function tag(text, name) {
  return text.match(new RegExp(`<${name}>([\\s\\S]*?)<\\/${name}>`))?.[1]?.trim() ?? "";
}

export function candidateArticles(text, now) {
  const entries = [];
  for (const [, item] of text.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const title = normalize(tag(item, "title"));
    const description = normalize(tag(item, "description"));
    const url = newsUrl(tag(item, "link"));
    const published = Date.parse(tag(item, "pubDate"));
    if (url && published <= now.getTime() && headline.test(title) &&
        !/تولیدکننده|بانک مرکزی/.test(title + " " + description)) {
      entries.push({ url, published });
    }
  }
  return [...new Set(entries.sort((a, b) => b.published - a.published).map(entry => entry.url))].slice(0, 3);
}

function timestamp(text) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(text)
    ? Date.parse(text) : NaN;
}

export function parseMehrCpi(text, url, now) {
  const canonical = text.match(/<link\b[^>]*\brel="canonical"[^>]*\bhref="([^"<>]+)"/)?.[1];
  if (newsUrl(canonical) !== url) throw new Error("mehr_canonical_mismatch");
  const published = timestamp(text.match(/<meta\b[^>]*\bproperty="article:published_time"[^>]*\bcontent="([^"<>]+)"/)?.[1]);
  const revised = text.match(/<meta\b[^>]*\bproperty="article:modified"[^>]*\bcontent="([^"<>]+)"/)?.[1];
  const modified = revised ? timestamp(revised) : published;
  if (!(published <= modified && modified <= now.getTime())) throw new Error("mehr_invalid_dates");

  const firstParagraph = text.match(/<div\b[^>]*\bitemprop="articleBody"[^>]*>\s*<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? "";
  const body = normalize(firstParagraph.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " "));
  const match = body.match(national);
  if (!match || !months.includes(match[1])) throw new Error("mehr_no_national_cpi_quote");
  const [, month, year, index, monthly, monthlyDirection, yoy, yoyDirection, annual, annualDirection] = match;
  const period = `${year}-${String(months.indexOf(month) + 1).padStart(2, "0")}`;
  if (period >= persianPeriod(new Date(published))) throw new Error("mehr_period_not_complete");

  const signed = (value, direction) => direction === "کاهش" ? "-" + value : value;
  const values = {
    index, monthly_percent: signed(monthly, monthlyDirection),
    year_on_year_percent: signed(yoy, yoyDirection), twelve_month_percent: signed(annual, annualDirection),
  };
  if (!(Number(index) > 0 && Number(index) < 100_000) ||
      Object.values(values).some(value => !/^-?\d{1,6}(?:\.\d{1,4})?$/.test(value) || Number(value) <= -100)) {
    throw new Error("mehr_invalid_value");
  }
  return { ...values, period, calendar: "solar-hijri", scope: "national_households",
    source_url: url, source: "Mehr News Agency", upstream: "Statistical Center of Iran",
    verification: "attributed_republication", publisher_published_at: new Date(published).toISOString(),
    publisher_modified_at: new Date(modified).toISOString() };
}

export async function collectMehrCpi(now, priorUrl, downloadSource = download) {
  let candidates = [];
  let feedError;
  try {
    const bytes = await downloadSource(mehrFeed, 150_000, 8_000, rss);
    candidates = candidateArticles(decoder.decode(bytes), now);
  } catch (error) {
    feedError = failureCode(error);
  }
  let reason = "mehr_no_matching_release";
  const urls = new Set([...candidates, newsUrl(priorUrl) ?? reviewedArticle]);
  let selected;
  for (const url of urls) {
    try {
      const bytes = await downloadSource(url, 200_000, 8_000, html);
      const latest = parseMehrCpi(decoder.decode(bytes), url, now);
      if (!selected || latest.period > selected.period ||
          (latest.period === selected.period && latest.publisher_modified_at > selected.publisher_modified_at)) {
        selected = { ...latest, payload_sha256: await sha256(bytes), retrieved_at: new Date().toISOString() };
      }
    } catch (error) {
      reason = failureCode(error);
    }
  }
  return { ...(selected ? { latest: selected } : { reason }), ...(feedError && { feed_error: feedError }) };
}
