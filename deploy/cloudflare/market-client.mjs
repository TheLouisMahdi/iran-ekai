export function attachMarketPanel(loadState, loadImmediately = false) {
  const panel = document.querySelector("#market-quotes");
  const lang = document.documentElement.lang;
  const fa = lang === "fa";
  const format = new Intl.NumberFormat(lang, { maximumFractionDigits: 4 });
  const time = new Intl.DateTimeFormat(lang, { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "medium" });
  const refresh = panel.querySelector(".refresh-quotes");
  const filters = panel.querySelectorAll("[data-filter]");
  const rows = panel.querySelectorAll("[data-market-group]");
  let pending = false;

  for (const button of filters) {
    button.addEventListener("click", () => {
      const filter = button.dataset.filter;
      for (const candidate of filters) candidate.setAttribute("aria-pressed", String(candidate === button));
      for (const row of rows) {
        const group = row.dataset.marketGroup;
        row.hidden = filter !== "all" && (filter === "gold" ? group === "currency" : group !== filter);
      }
    });
  }

  async function refreshMarketPanel() {
    if (document.hidden || pending) return;
    pending = refresh.disabled = true;
    const notice = panel.querySelector("[data-refresh-status]");
    try {
      const state = await loadState();
      for (const row of panel.querySelectorAll("[data-market-id]")) {
        const quote = state.quotes[row.dataset.marketId];
        if (!quote) {
          for (const cell of row.querySelectorAll("[data-value],[data-time],[data-status]")) cell.textContent = "—";
          row.querySelector("[data-time]").removeAttribute("datetime");
          continue;
        }
        row.querySelector("[data-value]").textContent = format.format(quote.value);
        const timestamp = row.querySelector("[data-time]");
        timestamp.textContent = time.format(new Date(quote.publisher_updated_at));
        timestamp.dateTime = quote.publisher_updated_at;
        row.querySelector("[data-status]").textContent = quote.stale ? (fa ? "قدیمی" : "Stale") : (fa ? "تازه" : "Fresh");
      }
      for (const status of panel.querySelectorAll("[data-provider-status]")) {
        const provider = state.providers[status.dataset.providerStatus];
        status.textContent = provider?.status === "available" ? (fa ? "دریافت شد" : "Received")
          : provider ? (fa ? "آخرین دریافت ناموفق" : "Latest check failed") : (fa ? "در انتظار دریافت" : "Awaiting first check");
      }
      notice.textContent = "";
    } catch {
      notice.textContent = fa ? "به‌روزرسانی قیمت‌ها انجام نشد." : "Prices could not be refreshed.";
    } finally {
      pending = refresh.disabled = false;
    }
  }

  refresh.addEventListener("click", refreshMarketPanel);
  setInterval(refreshMarketPanel, 60_000);
  document.addEventListener("visibilitychange", refreshMarketPanel);
  if (loadImmediately) refreshMarketPanel();
}

export const marketClient = `(${attachMarketPanel.toString()})(async () => {
  const response = await fetch("/markets.json", { cache: "no-store", redirect: "error" });
  if (!response.ok) throw new Error("Market data unavailable");
  return response.json();
});`;
