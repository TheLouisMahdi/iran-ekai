import { iranTaxAnswer } from "./iran-tax.mjs";
import { equityAnswer } from "./equity-market.mjs";
import { preciseFinanceAnswer } from "./finance-chat.mjs";
import { historicalValueAnswer } from "./historical-value.mjs";
import { forecastAnswer, conversationTopic } from "./forecast-chat.mjs";
import { answerQuestion } from "./assistant.mjs";
import { runAgent, workersInference } from "./agent.mjs";
import { tehranDay } from "./market-quotes.mjs";

export const ownerInferenceEnabled = env => env.OWNER_LLM_ENABLED === "1" && Boolean(env.AI && env.INTELLIGENCE);

export async function intelligenceRequest(env, path, payload) {
  const archive = env.INTELLIGENCE?.getByName("owner-v1");
  if (!archive) return new Response(null, { status: 503 });
  return archive.fetch(`https://intelligence.invalid${path}`, payload === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
}

async function archiveJson(env, path, payload) {
  const response = await intelligenceRequest(env, path, payload);
  if (!response.ok) throw new Error("intelligence_storage_unavailable");
  return response.json();
}

export async function answerWithIntelligence(env, question, sources, { useModel, search, recent = [], savedTopic = null }) {
  const structured = async history => iranTaxAnswer(question.question, question.lang) ?? preciseFinanceAnswer(question.question, question.lang) ??
    await historicalValueAnswer(question.question, question.lang, sources) ??
    forecastAnswer(question.question, question.lang, sources, history, question.context, savedTopic) ??
    await equityAnswer(question.question, question.lang, new Date(), sources);
  const topic = history => conversationTopic(question.question, history, question.context, savedTopic);
  const fallback = async reason => ({ ...((await structured(recent)) ?? await answerQuestion(question, sources)),
    forecast_context: topic(recent), ...(reason && { fallback_reason: reason }) });
  if (!useModel) return fallback();
  const direct = await structured(recent);
  if (direct) {
    const result = { ...direct, forecast_context:topic(recent) };
    const saved = await archiveJson(env, "/save-forecast-turn", { question:question.question, lang:question.lang, result })
      .catch(() => null);
    return saved?.status === "stored" ? result : { ...result, fallback_reason:"memory_unavailable" };
  }
  const inference = ownerInferenceEnabled(env) && workersInference(env.AI, env.INTELLIGENCE_MODEL);
  if (!inference) return fallback("inference_disabled");

  let claim;
  try {
    claim = await archiveJson(env, "/claim", { kind: "chat", at: Date.now() });
  } catch {
    return fallback("memory_unavailable");
  }
  if (claim.status !== "granted") return fallback(claim.status);
  let result;
  let stored;
  try {
    const history = recent.length ? recent : claim.history;
    result = await structured(history) ?? await runAgent({ inference, question: question.question, lang: question.lang, history,
      sources: { ...sources, search, forecasts: () => archiveJson(env, "/forecasts") } });
    result.forecast_context = topic(history);
  } catch {
    result = await fallback("hosted_inference_failed").catch(() => ({ method: "unavailable" }));
  } finally {
    stored = await archiveJson(env, "/finish", { ticket: claim.ticket, record: result && {
      question: question.question, lang: question.lang, date: new Date().toISOString(), result,
    } }).catch(() => null);
  }
  if (result.method === "unavailable") throw new Error("evidence_unavailable");
  if (["llm","tool_receipt","forecast_analysis"].includes(result.method) && stored?.status !== "stored") return fallback("memory_unavailable");
  return result;
}

export async function scheduledIntelligence(env, sources, scheduledTime) {
  if (!env.INTELLIGENCE) return;
  const now = new Date();
  const day = tehranDay(scheduledTime);
  if (day !== tehranDay(now)) return;
  const [samples, market, official] = await Promise.all([sources.history(), sources.market(), sources.official()]);
  const checked = now.toISOString();
  await archiveJson(env, "/update-alerts", { checked_at: checked, checks: {
    domestic_quotes: market.providers.nerkhara?.status !== "available" || market.quotes.usd?.stale !== false,
    world_gold: market.providers["gold-api.com"]?.status !== "available" || market.quotes.xau?.stale !== false,
    cpi_original: official.last_attempt?.status === "unavailable",
  } });
  if (samples) await archiveJson(env, "/update-forecast", { day, now: checked, samples });
  if (env.AUTONOMOUS_RESEARCH_ENABLED === "1") await runResearch(env, sources, now);
}

export async function runResearch(env, sources, now = new Date()) {
  if (!env.INTELLIGENCE || (env.AUTONOMOUS_RESEARCH_ENABLED !== "1" && !ownerInferenceEnabled(env))) {
    return { status: "inference_disabled" };
  }
  const inference = workersInference(env.AI, env.INTELLIGENCE_RESEARCH_MODEL ?? "@cf/openai/gpt-oss-120b");
  if (!inference) return { status: "inference_unavailable" };
  const claim = await archiveJson(env, "/claim", { kind: "research", at: now.getTime() });
  if (claim.status !== "granted") return { status: claim.status };
  const question = "ابتدا با ابزار search_domestic و یک کلیدواژهٔ کوتاه عمومی درباره اقتصاد ایران در مهر و ایرنا جست‌وجو کن. " +
    "از گزارش‌های واقعی یک سؤال آزمودنی انتخاب کن. هم‌موضوع نبودن دو گزارش به معنی تناقض نیست. " +
    "بعد از یافتن گزارش مرتبط، متن آن را با read_domestic_article و شناسهٔ مدرک بخوان. نتیجهٔ مبتنی بر تیتر را مقدماتی بدان. " +
    "بعد از جست‌وجو فقط یک شیء JSON با کلیدهای question, finding, hypotheses, missing_data, next_test, citation_ids بده. " +
    "hypotheses آرایهٔ دو فرضیهٔ رقیب و citation_ids آرایهٔ شناسه‌هایی مثل E1 است. باقی کلیدها رشته‌های کوتاه فارسی‌اند. " +
    "در رشته‌ها رقم و تاریخ ننویس. سامانه اطلاعات دقیق گزارش را از خود منبع نمایش می‌دهد. یافتهٔ مقدماتی را از فرضیه جدا کن.";
  let result;
  try {
    const past = (await archiveJson(env, "/reports")).filter(row => row.result?.method === "llm").slice(0, 4)
      .map(row => row.result.answer.split("\n")[0].slice(0, 240));
    const prompt = past.length ? question + " از تکرار این موضوعات بپرهیز " + JSON.stringify(past) : question;
    result = await runAgent({ inference, question: prompt, lang: "fa", research: true, now,
      sources: { ...sources, search: true, forecasts: () => archiveJson(env, "/forecasts") } });
  } catch {
    result = { status: "unavailable", method: "research_failed" };
  } finally {
    const stored = await archiveJson(env, "/finish", { ticket: claim.ticket,
      record: { date: now.toISOString(), question, lang: "fa", result } });
    if (stored.status !== "stored") throw new Error("research_storage_lease_expired");
  }
  return { status: result.status, method: result.method };
}
