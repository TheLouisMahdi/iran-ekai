import { escape, icon, shell } from "./ui-shell.mjs";
import { marketPanel } from "./ui-market.mjs";

export function chatPage(lang, hostedModel, markets, options = {}) {
  const fa = lang === "fa";
  const title = fa ? "دستیار اقتصادی" : "Economic assistant";
  const question = fa ? "سؤال شما" : "Your question";
  const settings = fa ? "تنظیمات گفت‌وگو" : "Conversation settings";
  const choices = fa
    ? ["وام ۵۰ میلیون، قسط ۱ میلیون از شهریور تا آبان ۱۴۰۵ چه ارزشی داشت؟", "افت قدرت خرید ۵۰ میلیون از اردیبهشت تا آبان ۱۴۰۵", "دلار و تتر چندند؟", "وقتی دلار تقریباً ثابت بود، سبد خوراکی چقدر تغییر کرد؟", "آخرین تورم مرکز آمار چیست؟", "مصالح چه اثری روی قیمت مسکن دارد؟", "قیمت متری گیشا و کرج", "قیمت پژو ۲۰۷ و دنا پلاس"]
    : ["50 million toman loan with 1 million monthly payments from 1405/06 to 1405/08", "What are the USD and USDT prices?", "How did the food basket change when USD was nearly flat?", "What is the latest SCI inflation?", "How do construction costs affect housing?", "Housing in Gisha and Karaj", "Peugeot 207 and Dena prices"];
  return shell(lang, "assistant", title, `
    <div class="assistant-layout">
      <section class="panel chat-panel" aria-labelledby="chat-title">
        <header class="chat-heading">
          <span class="tile blue">${icon("assistant")}</span><h1 id="chat-title">${title}</h1>
          ${hostedModel ? `<details class="chat-settings"><summary class="icon-button" aria-label="${settings}" title="${settings}">${icon("settings")}</summary>
            <div class="settings-body">
              <label><input type="checkbox" id="use-model" aria-describedby="model-privacy"> ${fa ? "پاسخ هوشمند و حافظه" : "AI answers and memory"}</label>
              <p id="model-privacy">${fa ? "پیام برای پاسخ به Cloudflare ارسال و برای ادامهٔ گفت‌وگو ذخیره می‌شود. اطلاعات مالی خصوصی وارد نکنید." : "Cloudflare processes your message and the conversation is saved for follow-ups. Keep private financial details out of messages."}</p>
              <label><input type="checkbox" id="allow-search"> ${fa ? "ارسال کلیدواژه‌های عمومی برای جست‌وجوی اینترنتی" : "Send public keywords for web research"}</label>
              <button type="button" id="clear-memory">${fa ? "پاک کردن گفت‌وگوی ذخیره‌شده" : "Clear saved conversation"}</button>
            </div></details>` : ""}
        </header>
        <div class="examples" role="group" aria-label="${fa ? "پرسش‌های پیشنهادی" : "Suggested questions"}">
          ${choices.map(choice => `<button type="button" data-question>${escape(choice)}</button>`).join("")}
        </div>
        <div class="chat-scroll" tabindex="0" role="region" aria-label="${fa ? "گفت‌وگو" : "Conversation"}">
          <ol id="transcript" role="log" aria-live="polite"></ol>
        </div>
        <form id="chat-form" method="post" action="${escape(options.endpoint ?? "/api/chat")}"${options.endpoint ? ' data-guest="true"' : ""}>
          ${options.endpoint ? `<p class="evidence-note">${fa ? "Cloudflare پیام‌ها را پردازش می‌کند. سابقهٔ مهمان فقط در این تب است." : "Cloudflare processes messages. Guest history stays in this tab."}</p>` : ""}
          <p id="chat-status" role="status"></p>
          <div class="composer">
            <label class="sr-only" for="question">${question}</label>
            <textarea id="question" rows="2" maxlength="420" dir="auto" placeholder="${question}" required></textarea>
            <button class="send-button" type="submit" aria-label="${fa ? "ارسال" : "Send"}" title="${fa ? "ارسال" : "Send"}">${icon("send")}</button>
          </div>
        </form>
      </section>
      ${marketPanel(lang, markets, { compact: true, quoteUrl: options.quoteUrl })}
    </div>
    <template id="assistant-avatar">${icon("assistant")}</template>
    <template id="user-avatar">${icon("user")}</template>
    <template id="source-icon">${icon("link")}</template>`,
    options.scripts ?? ["/ui/markdown.js", "/ui/math.js", "/chat.js", "/markets.js"], options);
}
