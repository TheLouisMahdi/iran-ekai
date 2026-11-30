import { mean } from "./prediction-core.mjs";

export const barrierVersion = "rolling-daily-peak-v1";
export const barrierHorizons = [1, 3, 7];
export const barrierOffsets = [-.15, -.10, -.075, -.05, -.03, -.02, -.01, 0, .01, .02, .03, .04, .05, .06, .08, .10, .12, .15, .20, .25];
const minWindows = 50;

// The issuance day is origin+1. The window starts on the next complete UTC day.
export function dailyPeakRatio(prices, origin, horizon) {
  const base = prices.get(origin);
  if (!(base > 0)) return null;
  let peak = 0;
  for (let day = origin + 2; day <= origin + horizon + 1; day++) {
    const price = prices.get(day);
    if (!(price > 0)) return null;
    peak = Math.max(peak, price);
  }
  return peak / base;
}

export function historicalPeaks(prices, origin, horizon) {
  const lead = horizon + 1;
  const ratios = [];
  // Use a rolling year of matured windows. Validation uses non-overlapping outcomes.
  for (let day = origin - lead; day >= origin - 365; day--) {
    const peak = dailyPeakRatio(prices, day, horizon);
    if (peak !== null) ratios.push(peak);
  }
  return ratios.sort((a, b) => a - b);
}

export function exceedanceProbability(ratios, ratio) {
  if (ratios.length < minWindows) return null;
  let lo = 0;
  let hi = ratios.length;
  while (lo < hi) {
    const i = Math.floor((lo + hi) / 2);
    if (ratios[i] <= ratio) lo = i + 1;
    else hi = i;
  }
  return (ratios.length - lo + 2) / (ratios.length + 4);
}

export function validateBarriers(prices, horizon) {
  const dates = [...prices.keys()];
  let next = dates[Math.floor(dates.length * 0.8)];
  const samples = [];
  for (const day of dates) {
    if (day < next) continue;
    const actual = dailyPeakRatio(prices, day, horizon);
    if (actual === null) continue;
    const ratios = historicalPeaks(prices, day, horizon);
    if (ratios.length < minWindows) continue;
    samples.push({ ratios, actual });
    next = day + horizon + 1;
  }
  return barrierOffsets.map(offset => {
    const ratio = 1 + offset;
    const outcomes = samples.map(({ ratios, actual }) => ({
      p:exceedanceProbability(ratios, ratio), hit:Number(actual > ratio),
    }));
    const n = outcomes.length;
    if (!n) return { offset, n, accepted:false };
    const hits = outcomes.reduce((sum, row) => sum + row.hit, 0);
    const bias = mean(outcomes.map(row => row.p)) - hits / n;
    const bins = [[], [], [], [], []];
    for (const row of outcomes) bins[Math.min(4, Math.floor(row.p * 5))].push(row);
    const ece = bins.filter(bin => bin.length).reduce((error, bin) =>
      error + bin.length / n * Math.abs(mean(bin.map(row => row.p - row.hit))), 0);
    const brier = mean(outcomes.map(row => (row.p - row.hit) ** 2));
    return { offset, n, hits, bias, ece, brier, accepted:n >= 50 && hits >= 5 && n - hits >= 5 && ece <= 0.12 && brier <= 0.25 };
  });
}

export function barrierProbability(distribution, threshold, base) {
  if (!distribution || !(threshold > 0 && base > 0)) return null;
  const ratio = threshold / base;
  const grid = distribution.validation;
  const right = grid.findIndex(row => 1 + row.offset >= ratio);
  if (right < 0) return null;
  const upper = grid[right];
  const lower = 1 + upper.offset === ratio ? upper : grid[right - 1];
  if (!upper.accepted || !lower?.accepted) return null;
  const value = exceedanceProbability(distribution.ratios, ratio);
  return value === null ? null : { value, windows:distribution.ratios.length, holdout:Math.min(lower.n, upper.n) };
}
