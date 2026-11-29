export const marketClient = `
const panel = document.querySelector("#market-quotes");
const format = new Intl.NumberFormat(document.documentElement.lang, { maximumFractionDigits: 4 });
const time = new Intl.DateTimeFormat(document.documentElement.lang, {
  timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "medium",
});
let pending = false;

async function refreshMarketPanel() {
  if (!panel || document.hidden || pending) return;
  pending = true;
  const fa = document.documentElement.lang === "fa";
  try {
    const response = await fetch("/markets.json", { cache: "no-store", redirect: "error" });
    if (!response.ok) throw new Error("Market data unavailable");
    const state = await response.json();
    for (const row of panel.querySelectorAll("[data-market-id]")) {
      const quote = state.quotes[row.dataset.marketId];
      if (!quote) continue;
      row.querySelector("[data-value]").textContent = format.format(quote.value);
      row.querySelector("[data-time]").textContent = time.format(new Date(quote.publisher_updated_at));
      row.querySelector("[data-status]").textContent = quote.stale ? (fa ? "قدیمی" : "Stale") : (fa ? "تازه" : "Fresh");
    }
    for (const status of panel.querySelectorAll("[data-provider-status]")) {
      const provider = state.providers[status.dataset.providerStatus];
      status.textContent = provider?.status === "available" ? (fa ? "دریافت شد" : "Received")
        : provider ? (fa ? "آخرین دریافت ناموفق" : "Latest check failed") : (fa ? "در انتظار دریافت" : "Awaiting first check");
    }
    panel.querySelector("[data-refresh-status]").textContent = "";
  } catch {
    panel.querySelector("[data-refresh-status]").textContent = fa ? "به‌روزرسانی صفحه در دسترس نیست." : "Browser refresh unavailable.";
  } finally {
    pending = false;
  }
}

setInterval(refreshMarketPanel, 60_000);
document.addEventListener("visibilitychange", refreshMarketPanel);
`;
