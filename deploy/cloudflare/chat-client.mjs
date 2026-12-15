const renderClient = memoryControls => String.raw`
"use strict";
const form = document.getElementById("chat-form");
const input = document.getElementById("question");
const transcript = document.getElementById("transcript");
const scroll = transcript.parentElement;
const status = document.getElementById("chat-status");
const send = form.querySelector('button[type="submit"]');
const model = document.getElementById("use-model");
const search = document.getElementById("allow-search");
const clear = document.getElementById("clear-memory");
const language = document.documentElement.lang;
const text = (fa, en) => language === "fa" ? fa : en;
let context = null;
let forecastTopic = null;

function remember(question, answer) {
  recentTurns = [...recentTurns, { question: question.slice(0, 320), answer: answer.slice(0, 500) }].slice(-3);
}

function requestBody(question) {
  const payload = { question, lang: language, context, forecast_context: forecastTopic, history: recentTurns.slice() };
  if (!guest) {
    payload.use_model = model?.checked ?? false;
    payload.allow_search = search?.checked ?? false;
  }
  let body = JSON.stringify(payload);
  while (payload.history.length && new TextEncoder().encode(body).length > 4096) {
    payload.history.shift();
    body = JSON.stringify(payload);
  }
  return body;
}
const guest = form.dataset.guest === "true";
let recentTurns = [];

function httpsLink(value) {
  if (typeof value !== "string" || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password;
}

const markdown = window.markdownit?.({ html: false, breaks: true, maxNesting: 20 });
if (markdown) {
  markdown.validateLink = httpsLink;
  markdown.disable("image");
  markdown.inline.ruler.before("escape", "economic_math", (state, silent) => {
    const start = state.pos;
    const pair = [["\\(", "\\)"], ["\\[", "\\]"], ["$$", "$$"], ["$", "$"]]
      .find(([open]) => state.src.startsWith(open, start));
    if (!pair) return false;
    const [open, close] = pair;
    const from = start + open.length;
    const end = state.src.indexOf(close, from);
    if (open === "$" && (end < 0 || /\s/.test(state.src[from]) || /\s/.test(state.src[end - 1]) ||
        /\d/.test(state.src[end + 1] ?? "") || state.src.slice(from, end).includes("\n"))) return false;
    if (end <= from || end - from > 1600) return false;
    if (!silent) {
      const token = state.push("economic_math", "", 0);
      token.content = state.src.slice(from, end);
      token.meta = open === "$$" || open === "\\[";
    }
    state.pos = end + close.length;
    return true;
  });
  markdown.renderer.rules.economic_math = (tokens, index) => {
    const { content, meta: display } = tokens[index];
    const rendered = window.katex?.renderToString(content, {
      output: "mathml", displayMode: display, throwOnError: false,
      trust: false, maxExpand: 300, maxSize: 12, strict: "ignore",
    }) ?? markdown.utils.escapeHtml(content);
    return '<span class="math-' + (display ? "display" : "inline") + '" dir="ltr">' + rendered + "</span>";
  };
  const heading = (tokens, index, options, env, self) => {
    const token = tokens[index];
    if (token.tag === "h1") token.tag = "h2";
    return self.renderToken(tokens, index, options);
  };
  markdown.renderer.rules.heading_open = heading;
  markdown.renderer.rules.heading_close = heading;
}

function richAnswer(body) {
  const prose = document.createElement("div");
  prose.className = "prose";
  prose.dir = "auto";
  if (!markdown) {
    prose.classList.add("user-text");
    prose.textContent = body;
    return prose;
  }
  const parsed = new DOMParser().parseFromString(markdown.render(body), "text/html");
  for (const table of parsed.querySelectorAll("table")) {
    const wrapper = parsed.createElement("div");
    wrapper.className = "market-values";
    wrapper.tabIndex = 0;
    wrapper.setAttribute("role", "region");
    wrapper.setAttribute("aria-label", text("جدول پاسخ", "Answer table"));
    for (const header of table.querySelectorAll("thead th")) header.scope = "col";
    table.replaceWith(wrapper);
    wrapper.append(table);
  }
  prose.append(...parsed.body.childNodes);
  return prose;
}

function message(role, body, label) {
  const isUser = role === "user";
  const item = document.createElement("li");
  item.className = "message " + role + "-message";
  const avatar = document.createElement("span");
  avatar.className = "avatar";
  avatar.append(document.getElementById(role + "-avatar").content.cloneNode(true));
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  const author = document.createElement("header");
  author.textContent = isUser ? text("شما", "You") : label;
  bubble.append(author);
  if (isUser) {
    const paragraph = document.createElement("p");
    paragraph.dir = "auto";
    paragraph.className = "user-text";
    paragraph.textContent = body;
    bubble.append(paragraph);
  } else {
    bubble.append(richAnswer(body));
  }
  item.append(avatar, bubble);
  transcript.append(item);
  if (transcript.children.length > 24) transcript.firstElementChild.remove();
  scroll.scrollTop = scroll.scrollHeight;
  return bubble;
}

function showAnswer(result) {
  if (typeof result?.answer !== "string") return;
  const bubble = message("assistant", result.answer, ["deterministic_evidence","tool_receipt","economic_calculation"].includes(result.method)
    ? text("پاسخ داده‌ای", "Data answer") : result.method === "forecast_analysis"
      ? text("تحلیل پیش‌بینی", "Forecast analysis") : text("دستیار", "Assistant"));
  if (result.status === "unverified" && !result.calculation_verified && !result.trace?.some(step => step.name === "calculator" && step.status === "ok")) {
    const note = document.createElement("p");
    note.className = "evidence-note";
    note.textContent = text("این پاسخ با منبعی تأیید نشده است.", "This answer has no verified supporting source.");
    bubble.append(note);
  }
  const sources = (result.citations ?? []).filter(source => httpsLink(source.url));
  if (!sources.length) return;
  const citations = document.createElement("details");
  citations.className = "citations";
  citations.open = true;
  const summary = document.createElement("summary");
  summary.textContent = text("منابع", "Sources") + " (" + new Intl.NumberFormat(language).format(sources.length) + ")";
  const list = document.createElement("ol");
  for (const source of sources) {
    const link = document.createElement("a");
    link.href = source.url;
    const label = document.createElement("bdi");
    label.textContent = (source.id ? "[" + source.id + "] " : "") + source.name;
    link.append(document.getElementById("source-icon").content.cloneNode(true), label);
    const ref = document.createElement("li");
    ref.append(link);
    if (source.published_at) {
      const stamp = document.createElement("bdi");
      stamp.textContent = " · " + source.published_at;
      ref.append(stamp);
    }
    list.append(ref);
  }
  citations.append(summary, list);
  bubble.append(citations);
  scroll.scrollTop = scroll.scrollHeight;
}

${memoryControls}
async function ask(question) {
  const response = await fetch(form.action, { method: "POST", redirect: "error", credentials: guest ? "omit" : "same-origin",
    headers: { "Content-Type": "application/json", "X-Ekai-Chat": "1" },
    body: requestBody(question) });
  if (response.status === 429) throw new Error("rate_limited");
  if (!response.ok) throw new Error("unavailable");
  return response.json();
}

for (const button of document.querySelectorAll("button[data-question]")) {
  button.addEventListener("click", () => {
    input.value = button.textContent;
    input.focus();
  });
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (send.disabled || !input.value.trim()) return;
  const question = input.value.trim();
  input.value = "";
  send.disabled = true;
  if (clear) clear.disabled = true;
  status.textContent = text("در حال بررسی داده‌ها…", "Checking evidence…");
  message("user", question);
  try {
    const result = await ask(question);
    remember(question, result.answer);
    context = result.context;
    forecastTopic = result.forecast_context ?? null;
    showAnswer(result);
    status.textContent = result.fallback_reason === "daily_budget_exhausted"
      ? text("سهمیهٔ پاسخ هوشمند امروز مصرف شده است. این پاسخ از داده‌های موجود است.", "Today’s AI budget is exhausted. This answer uses the available data.")
      : result.fallback_reason
      ? text("پاسخ از داده‌های موجود تهیه شد.", "Answered from available data.") : "";
  } catch (error) {
    status.textContent = error.message === "rate_limited"
      ? text("یک دقیقه صبر کنید و دوباره سؤال بپرسید.", "Please wait a minute before asking again.")
      : text("پاسخ دریافت نشد. دوباره تلاش کنید.", "No response received. Try again.");
    if (!input.value) input.value = question;
  } finally {
    send.disabled = false;
    if (clear) clear.disabled = false;
    input.focus();
  }
});
`;

export const publicChatClient = renderClient("");
export const chatClient = renderClient(String.raw`async function loadMemory() {
  if (!model) return;
  send.disabled = clear.disabled = true;
  try {
    const response = await fetch("/api/memory", { redirect: "error" });
    if (!response.ok) throw new Error("unavailable");
    const records = await response.json();
    for (const record of records.reverse()) {
      if (!record.result?.answer) continue;
      message("user", record.question);
      showAnswer(record.result);
      context = record.result.context;
      forecastTopic = record.result.forecast_context ?? null;
      remember(record.question, record.result.answer);
    }
  } catch {
    status.textContent = text("گفت‌وگوی ذخیره‌شده در دسترس نیست.", "Saved conversation is unavailable.");
  } finally {
    send.disabled = clear.disabled = false;
  }
}

clear?.addEventListener("click", async () => {
  if (!confirm(text("گفت‌وگوی ذخیره‌شده پاک شود؟", "Clear saved conversation?"))) return;
  send.disabled = clear.disabled = true;
  try {
    const response = await fetch("/api/memory", { method: "POST", redirect: "error", headers: { "X-Ekai-Chat": "1" } });
    if (!response.ok) throw new Error("unavailable");
    transcript.replaceChildren();
    context = null;
    recentTurns = [];
    forecastTopic = null;
    status.textContent = text("گفت‌وگو پاک شد.", "Saved conversation cleared.");
  } catch {
    status.textContent = text("پاک کردن انجام نشد. دوباره تلاش کنید.", "Could not clear the conversation. Try again.");
  } finally {
    send.disabled = clear.disabled = false;
  }
});
loadMemory();
`);
