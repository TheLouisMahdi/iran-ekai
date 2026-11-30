import { download, sha256 } from "./retrieval.mjs";

const feeds = {
  mehr: { origin: "https://www.mehrnews.com", name: "Mehr News Agency" },
  irna: { origin: "https://www.irna.ir", name: "Islamic Republic News Agency" },
};

export function httpsUrl(value) {
  const parsed = typeof value === "string" && URL.canParse(value) ? new URL(value) : null;
  return parsed?.protocol === "https:" && !parsed.username && !parsed.password ? parsed : null;
}

export function publicQuery(value) {
  const query = typeof value === "string" ? value.normalize("NFKC").replace(/[،,؛;؟?]/gu, " ")
    .replace(/\s+/gu, " ").trim() : "";
  if (!/^[\p{L}\p{M}\p{Nd}\u200c -]{3,88}$/u.test(query) || /\p{Nd}{5,}/u.test(query)) {
    throw new Error("invalid_public_keywords");
  }
  return query;
}

function field(item, tag, limit = 260) {
  return (item.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`))?.[1] ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, " ")
    .replace(/&(?:amp|quot|lt|gt|apos|nbsp|#\d+);/g, match => ({ "&amp;": "&", "&quot;": '"',
      "&apos;": "'" }[match] ?? " ")).replace(/\s+/gu, " ").trim().slice(0, limit);
}

function rssArticles(text, source, now) {
  const results = [];
  for (const [, item] of text.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const url = httpsUrl(field(item, "link", 900));
    const title = field(item, "title");
    const published = Date.parse(field(item, "pubDate"));
    if (url?.origin !== source.origin || !/^\/news\/\d{5,12}\//.test(url.pathname) || !title ||
      !Number.isFinite(published) || published > now.getTime() || results.some(row => row.url === url.href)) continue;
    results.push({ name: source.name, url: url.href, title, summary: field(item, "description"),
      published_at: new Date(published).toISOString() });
    if (results.length === 3) break;
  }
  return results;
}

export async function searchNews({ query: input, source }, now, downloadSource = download) {
  const query = publicQuery(input);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let url;
  let payload;
  let results;
  if (Object.hasOwn(feeds, source)) {
    url = new URL("/rss", feeds[source].origin);
    url.searchParams.set("kw", query);
    payload = await downloadSource(url.href, 200_000, 8_000, /^(?:application\/(?:rss\+xml|xml)|text\/xml)\b/i);
    results = rssArticles(decoder.decode(payload), feeds[source], now);
  } else if (source === "gdelt") {
    url = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
    url.search = new URLSearchParams({ query, mode: "artlist", maxrecords: "8", format: "json" });
    payload = await downloadSource(url.href, 85_000, 9_000, /^application\/json\b/i);
    const document = JSON.parse(decoder.decode(payload));
    results = (Array.isArray(document.articles) ? document.articles : []).flatMap(article => {
      const link = httpsUrl(article.url);
      if (!link || typeof article.title !== "string" || !article.title) return [];
      return [{ name: link.hostname, url: link.href, title: article.title.slice(0, 260),
        indexed_at: typeof article.seendate === "string" ? article.seendate.slice(0, 16) : null,
        domestic: article.sourcecountry === "Iran" }];
    }).sort((a, b) => Number(b.domestic) - Number(a.domestic));
  } else {
    throw new Error("unknown_research_source");
  }
  const digest = await sha256(payload);
  const seen = new Set();
  const evidence = results.filter(item => {
    if (seen.has(item.url) || seen.has(item.title)) return false;
    seen.add(item.url);
    seen.add(item.title);
    return true;
  }).slice(0, 3).map(item => ({ ...item, kind: "discovery", upstream: source, retrieved_at: now.toISOString(),
    search_url: url.href, payload_sha256: digest }));
  return { data: { query, source, count: evidence.length, verification: "publisher_feed_or_index_lead" }, evidence };
}

export async function readDomesticArticle(lead, downloadSource=download) {
  const publisher=feeds[lead?.upstream];
  const url=httpsUrl(lead?.url);
  if(lead?.kind!=="discovery" || !publisher || url?.origin!==publisher.origin ||
      !/^\/news\/\d{5,12}\//.test(url.pathname) || url.search || url.hash) throw Error("unknown_article");
  const raw=await downloadSource(url.href,480000,8000,/^text\/html\b/i);
  const html=new TextDecoder("utf-8",{fatal:true}).decode(raw)
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi," ");
  const body=/<(?:div|section)\b[^>]*\bclass=["'][^"']*\bitem-text\b[^"']*["'][^>]*>([\s\S]{1,90000}?)(?:<\/(?:div|section)>)/i.exec(html)?.[1];
  const paragraphs=[...(body??"").matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map(m=>m[1].replace(/<[^>]*>/g," ").replace(/&(?:nbsp|zwnj|amp|#\d+);/g," ").replace(/\s+/gu," ").trim())
    .filter(p=>p.length>=30);
  if(!paragraphs.length)throw Error("article_text_unavailable");
  const retrieved_at=new Date().toISOString();
  return {data:{title:lead.title,excerpt:paragraphs.slice(0,3).join("\n").slice(0,900),verification:"attributed_publisher_text"},
    evidence:[{url:url.href,name:publisher.name,title:lead.title,kind:"publisher_article",upstream:lead.upstream,
      published_at:lead.published_at,retrieved_at,payload_sha256:await sha256(raw)}]};
}
