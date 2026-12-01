import topics from "../../data/finance/topics.json" with { type:"json" };
import sources from "../../data/finance/sources.json" with { type:"json" };
import { normalize } from "./persian.mjs";

const iranGuide = { 1:"statements", 2:"cash_flow", 8:"inventory", 11:"depreciation", 43:"revenue" };

export const financeTopics = Object.keys(topics);

export function financeSourceEvidence(ids) {
  return [...new Set(ids)].map(id => {
    const { name, url, scope } = sources[id];
    return { name, url, kind:scope };
  });
}

export const financeEvidence = ids => financeSourceEvidence(ids.flatMap(id => topics[id]?.sources ?? []));

export function financialReferences({ topic, query, lang }) {
  if (!["en", "fa"].includes(lang) || typeof query !== "string" || query.length > 420) {
    throw Error("invalid_finance_lookup");
  }
  const normalized = normalize(query.toLowerCase());
  const number = normalized.match(/(?:استاندارد(?: حسابداری)?(?: شماره)?|iranian accounting standard)\s*(?:شماره\s*)?(\d{1,2})(?!\d)/u)?.[1];
  const standard = number && sources["iran-standard-" + Number(number) + "-copy"];
  if (topic === "auto" && standard) {
    const relevant = topics[iranGuide[Number(number)]];
    const summary = lang === "fa"
      ? "این پیوند به نسخهٔ بازنشرشده می‌رود. تاریخ اجرا و اصلاحیه‌های قابل اعمال را برای دوره و نوع واحد گزارشگر با مرجع رسمی تطبیق دهید."
      : "This link is a republication. Check effective dates and amendments for the period and reporting entity against the official publication.";
    return { data:[{ topic:"iran_reporting", standard_number:Number(number), title:standard.name,
      summary:summary + (relevant ? " " + relevant.summary[lang] : ""), frameworks:[standard.scope] }],
      evidence:[{ name:standard.name, url:standard.url, kind:standard.scope }] };
  }
  const text = (" " + normalized.replace(/[^\p{L}\d-]+/gu, " ") + " ");
  const ids = topic === "auto" ? Object.entries(topics).map(([id, row]) => [
    id, Math.max(0, ...row.keywords.filter(keyword => text.includes(" " + keyword + " ")).map(keyword => keyword.length)),
  ]).filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id) :
    Object.hasOwn(topics, topic) ? [topic] : [];
  return { data:ids.map(id => ({ topic:id, title:topics[id].title[lang],
    summary:topics[id].summary[lang], frameworks:[...new Set(topics[id].sources.map(source => sources[source].scope))] })),
    evidence:financeEvidence(ids) };
}

export function financeReferenceAnswer(question, lang) {
  const { data, evidence } = financialReferences({ topic:"auto", query:question, lang });
  if (!data.length) return null;
  return { answer:data.map(row => "**" + row.title + "**\n\n" + row.summary).join("\n\n"),
    method:"deterministic_evidence", status:"partial", context:null, citations:evidence };
}
