export const targets = ["usd", "usdt", "gold-18k"];
export const horizons = [1, 3, 7, 14, 30];
export const featureVersion = "utc-mean-log-v1";
export const dayMs = 86400000;
export const dayKey = label => Date.parse(label + "T00:00:00Z") / dayMs;
export const dayLabel = key => new Date(key * dayMs).toISOString().slice(0, 10);
export const historyUrl = target => "https://nerkhara.com/api/v1/history/" + target + ".json";
export const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
export function quantile(sorted, level) {
  const index = (sorted.length - 1) * level;
  const low = Math.floor(index);
  return sorted[low] + (sorted[Math.ceil(index)] - sorted[low]) * (index - low);
}

export function readSeries(body, target, cutoff) {
  const stamp = /Z$|[+-]\d\d:\d\d$/.test(body.generated_utc) ? body.generated_utc : body.generated_utc + "Z";
  const generated = Date.parse(stamp);
  if (!targets.includes(target) || body.api !== "nerkhara/v1" || body.id !== target || body.unit !== "toman" ||
      body.documentation !== "https://nerkhara.com/en/api/" || !body.point?.includes("UTC day") ||
      !Number.isFinite(generated) || generated > cutoff || !Array.isArray(body.points) ||
      !body.points.length || body.points.length > 20000 ||
      body.first !== body.points[0][0] || body.last !== body.points.at(-1)[0]) throw Error("invalid_history");
  const prices = new Map();
  let previous = -Infinity;
  for (const [date, price] of body.points) {
    const day = dayKey(date);
    if (!Number.isInteger(day) || dayLabel(day) !== date || day <= previous ||
        day > Math.floor(generated/dayMs) || !(Number.isFinite(price) && price > 0)) throw Error("invalid_observation");
    previous = day;
    if (day < Math.floor(generated/dayMs)) prices.set(day, price);
  }
  return { prices, generated: new Date(generated).toISOString() };
}

export function features(prices, day) {
  const changes = [];
  for (let i = day - 27; i <= day; i++) {
    if (!prices.has(i) || !prices.has(i-1)) return null;
    changes.push(Math.log(prices.get(i) / prices.get(i-1)));
  }
  const momentum = mean(changes.slice(-7));
  const slow = mean(changes);
  const volatility = Math.sqrt(mean(changes.map(value => (value - slow) ** 2)));
  return { momentum, slow, volatility, last: changes.at(-1), level: prices.get(day) };
}

export function candidateReturns(f, horizon, fit) {
  const steps = horizon + 1;
  return { persistence: 0, drift: steps * f.slow, smoothed: -0.5 * f.last,
    ridge: fit.coefficients.reduce((sum, coef, i) => sum + coef * [1, f.momentum, f.last, f.volatility][i], 0),
    momentum: steps * f.momentum };
}

export function infer(f, horizon, fit) {
  const regime = f.volatility > fit.volatilityCut ? "higher" : "lower";
  const candidates = candidateReturns(f, horizon, fit);
  const weights = fit.weights[regime];
  const center = Object.entries(weights).reduce((sum, [id, weight]) => sum + candidates[id] * weight, 0);
  const level = r => f.level * Math.exp(center + r);
  const bounds = fit.quantiles;
  const prediction = { regime, point: level(0), median: level(bounds[50]), expected: level(Math.log(fit.meanResidualFactor)),
    intervals: Object.fromEntries([[50,25,75],[80,10,90],[95,2.5,97.5]].map(([p,l,u]) => [p,[level(bounds[l]),level(bounds[u])]])),
    candidates: Object.fromEntries(Object.entries(candidates).map(([id,r]) => [id, f.level * Math.exp(r)])),
    weights };
  const levels = [prediction.point, prediction.median, prediction.expected, ...Object.values(prediction.intervals).flat(), ...Object.values(prediction.candidates)];
  if (!levels.every(value => Number.isFinite(value) && value > 0)) throw Error("invalid_forecast_level");
  return prediction;
}

export function conditionalPurchasingPower(principal, annualRates, years) {
  if (!(Number.isFinite(principal) && principal > 0) || ![0.25,0.5,1,2].includes(years) ||
      !Array.isArray(annualRates) || annualRates.length < 1 || annualRates.length > 6 ||
      annualRates.some(r => !Number.isFinite(r) || r <= -100 || r > 1000)) throw Error("invalid_scenario");
  return annualRates.map(rate => {
    const purchasing_power = principal / (1 + rate / 100) ** years;
    if (!Number.isFinite(purchasing_power) || purchasing_power <= 0) throw Error("invalid_scenario");
    return { annual_inflation_percent: rate, years, purchasing_power };
  });
}
