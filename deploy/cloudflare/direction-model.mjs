import { mean } from "./prediction-core.mjs";

// A Beta(2,2)-smoothed rolling frequency. Every outcome must have matured by origin.
export function rollingDirection(prices, origin, horizon, window = 365) {
  let up = 0;
  let n = 0;
  const lead = horizon + 1;
  for (let start = origin - window; start <= origin - lead; start++) {
    if (!prices.has(start) || !prices.has(start + lead)) continue;
    up += Number(prices.get(start + lead) > prices.get(start));
    n++;
  }
  return n >= 120 ? (up + 2) / (n + 4) : null;
}

export function directionValidation(prices, horizon) {
  const origins = [...prices.keys()];
  const first = origins[Math.floor(origins.length * 0.8)];
  const samples = [];
  let next = first;
  for (const day of origins) {
    const end = day + horizon + 1;
    if (day < next || !prices.has(end)) continue;
    const p = rollingDirection(prices, day, horizon);
    if (p === null) continue;
    samples.push({ p, up:Number(prices.get(end) > prices.get(day)) });
    next = end;
  }
  const n = samples.length;
  if (!n) return { accepted:false, n };
  const average = mean(samples.map(row => row.p));
  const frequency = mean(samples.map(row => row.up));
  const brier = mean(samples.map(row => (row.p - row.up) ** 2));
  const bins = [[], [], [], [], []];
  for (const sample of samples) bins[Math.min(4, Math.floor(sample.p * 5))].push(sample);
  const ece = bins.filter(bin => bin.length).reduce((error, bin) =>
    error + (bin.length / n) * Math.abs(mean(bin.map(row => row.p)) - mean(bin.map(row => row.up))), 0);
  return { accepted:n >= 50 && brier <= 0.25 && ece <= 0.12, n, mean:average, frequency, brier, ece };
}
