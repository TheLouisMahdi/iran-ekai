export function attachMarketPanel(loadState, loadImmediately = false) {
  const panel = document.querySelector("#market-quotes");
  const lang = document.documentElement.lang;
  const fa = lang === "fa";
  const format = new Intl.NumberFormat(lang, { maximumFractionDigits: 4 });
  const time = new Intl.DateTimeFormat(lang, { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "medium" });
  const refresh = panel.querySelector(".refresh-quotes");
  const filters = panel.querySelectorAll("[data-filter]");
  const rows = panel.querySelectorAll("[data-market-group]");
  function showMonth() {
    const month = panel.querySelector("[data-food-month]");
    for (const view of panel.querySelectorAll("[data-food-period]")) {
      view.hidden = view.dataset.foodPeriod !== month.value;
    }
  }
  panel.addEventListener("change", e=>{if (e.target.matches("[data-food-month]")) showMonth();});
  showMonth();
  let pending = false;

  function applyFilter() {
    const filter=Array.from(filters).find(b=>b.dataset.filter===location.hash.slice(1))?.dataset.filter??"all";
    panel.querySelector("[data-economic-status]").hidden =
      panel.querySelector("[data-food]").hidden = !["all","food"].includes(filter);
    for (const section of panel.querySelectorAll("[data-sector]")) {
      section.hidden=filter!=="all" && section.dataset.sector!==filter;
    }
    panel.querySelector("[data-live-prices]").hidden = refresh.hidden = !["all","gold","currency"].includes(filter);
    for (const candidate of filters) candidate.setAttribute("aria-pressed", String(candidate.dataset.filter===filter));
    for (const row of rows) {
      const group = row.dataset.marketGroup;
      row.hidden = filter !== "all" && (filter === "gold" ? group === "currency" : group !== filter);
    }
  }
  for (const button of filters) button.addEventListener("click",()=>{
    history.replaceState(null,"","#"+button.dataset.filter);
    applyFilter();
  });
  window.addEventListener("hashchange",applyFilter);
  panel.addEventListener("prices-updated",()=>{showMonth();applyFilter();});
  applyFilter();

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
