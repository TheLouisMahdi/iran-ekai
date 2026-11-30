import { attachMarketPanel } from "./market-client.mjs";
import { parseDomestic, parseWorldGold, marketView } from "./market-data.mjs";

const feeds = [
  { name: "nerkhara", url: "https://nerkhara.com/api/v1/latest.json", parse: parseDomestic, interval: 600_000 },
  { name: "gold-api.com", url: "https://api.gold-api.com/price/XAU", parse: parseWorldGold, interval: 60_000 },
];
const cache = new Map();

async function readFeed(feed) {
  const last = cache.get(feed.name);
  if (last && Date.now() - last.at < feed.interval) return last;
  let quotes = last?.quotes ?? {};
  let status = "unavailable";
  try {
    const response = await fetch(feed.url, { credentials: "omit", redirect: "error", signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw Error("Source unavailable");
    quotes = feed.parse(await response.json(), Date.now());
    status = "available";
  } catch {
    // Keep the publisher timestamp on any previously received observations.
  }
  const next = { at: Date.now(), quotes, status };
  cache.set(feed.name, next);
  return next;
}

attachMarketPanel(async () => {
  const results = await Promise.all(feeds.map(readFeed));
  const providers = Object.fromEntries(feeds.map((feed, i) => [feed.name, { status: results[i].status }]));
  return marketView({ quotes: Object.assign({}, ...results.map(result => result.quotes)), providers });
}, true);
