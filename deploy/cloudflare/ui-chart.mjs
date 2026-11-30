import { escape } from "./ui-shell.mjs";

export function historyChart(points, lang, label, unit) {
  const series = points.filter(point => Number.isFinite(point.value) && Number.isFinite(point.x))
    .sort((a, b) => a.x - b.x);
  if (series.length < 2 || series[0].x === series.at(-1).x) return "";
  const fa = lang === "fa";
  const numbers = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const min = Math.min(...series.map(point => point.value));
  const max = Math.max(...series.map(point => point.value));
  const step = max - min || Math.max(Math.abs(min) * 0.05, 1);
  const low = min - step * 0.12;
  const high = max + step * 0.12;
  const x = point => 88 + (point.x - series[0].x) * 496 / (series.at(-1).x - series[0].x);
  const y = value => 158 - (value - low) * 142 / (high - low);
  const coords = series.map(point => `${x(point).toFixed(2)},${y(point.value).toFixed(2)}`);
  const ticks = [max, (min + max) / 2, min].filter((value, index, all) => all.indexOf(value) === index);
  return `<figure class="history-chart" aria-label="${escape(label)}">
    <div class="chart-meta"><span>${escape(unit)}</span><bdi>${escape(series[0].label)} — ${escape(series.at(-1).label)}</bdi></div>
    <svg dir="ltr" viewBox="0 0 600 176" role="img" aria-label="${escape(label)}">
      ${ticks.map(value => `<path class="chart-gridline" d="M88 ${y(value)}H584"/><text x="79" y="${y(value)}" dominant-baseline="middle" text-anchor="end">${numbers.format(value)}</text>`).join("")}
      <polygon class="chart-fill" points="88,158 ${coords.join(" ")} 584,158"/>
      <polyline class="chart-line" points="${coords.join(" ")}"/>
      ${series.map(point => `<circle class="chart-point" cx="${x(point)}" cy="${y(point.value)}" r="3"><title>${escape(point.label)} · ${numbers.format(point.value)} ${escape(unit)}</title></circle>`).join("")}
    </svg><figcaption class="sr-only">${fa ? "مقادیر دقیق در جدول داده‌ها آمده است." : "Exact values are listed in the data table."}</figcaption></figure>`;
}
