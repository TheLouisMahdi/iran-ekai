export const chatClient = `
"use strict";
const form = document.getElementById("chat-form");
const input = document.getElementById("question");
const transcript = document.getElementById("transcript");
const status = document.getElementById("chat-status");
const send = form.querySelector('button[type="submit"]');
const language = document.documentElement.lang;
const text = (fa, en) => language === "fa" ? fa : en;
let context = null;

function message(author, body) {
  const item = document.createElement("li");
  const heading = document.createElement("h3");
  heading.textContent = author;
  const paragraph = document.createElement("p");
  paragraph.dir = "auto";
  paragraph.textContent = body;
  item.append(heading, paragraph);
  transcript.append(item);
  if (transcript.children.length > 24) transcript.firstElementChild.remove();
  return item;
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
  status.textContent = text("در حال بررسی داده…", "Checking evidence…");
  message(text("شما", "You"), question);
  try {
    const response = await fetch("/api/chat", { method: "POST", redirect: "error",
      headers: { "Content-Type": "application/json", "X-Ekai-Chat": "1" },
      body: JSON.stringify({ question, lang: language, context }) });
    if (!response.ok) throw new Error("unavailable");
    const result = await response.json();
    context = result.context;
    const item = message("iran'eka'i", result.answer);
    if (result.citations.length) {
      const refs = document.createElement("ul");
      for (const source of result.citations) {
        if (new URL(source.url).protocol !== "https:") continue;
        const link = document.createElement("a");
        link.href = source.url;
        link.textContent = source.name;
        const ref = document.createElement("li");
        ref.append(link);
        if (source.published_at) {
          const stamp = document.createElement("bdi");
          stamp.textContent = " · " + source.published_at;
          ref.append(stamp);
        }
        refs.append(ref);
      }
      item.append(refs);
    }
    status.textContent = "";
  } catch {
    status.textContent = text("پاسخ دریافت نشد. اگر نشست منقضی شده، صفحه را دوباره باز کن.",
      "No response received. Reopen the page if your session has expired.");
    input.value = question;
  } finally {
    send.disabled = false;
    input.focus();
  }
});
`;
