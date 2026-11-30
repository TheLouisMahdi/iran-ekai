const amountPattern = /(?<![\d.,٬])(\d{1,3}(?:[,٬]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?:\s*(هزار|میلیون|میلیارد|thousand|million|billion|[kmb])(?![\p{L}\d]))?(?:\s*(تومان|تومن|ریال|tomans?|rials?|irt|irr)(?![\p{L}\d]))?/giu;
const scale = { هزار:1e3, میلیون:1e6, میلیارد:1e9, thousand:1e3, million:1e6, billion:1e9, k:1e3, m:1e6, b:1e9 };

export function parseBarrier(text) {
  const crossing = /عبور|رد (?:بش|شو|کن|شه|میشه|می شه)|بگذره|بالاتر|بیشتر از|(?:\b(?:exceed(?:s|ed)?|cross(?:es|ed)?|above|surpass(?:es|ed)?)\b)/u;
  if (!crossing.test(text) || !/احتمال|شانس|چند درصد|\b(?:probability|odds|chance|likely)\b/u.test(text)) return null;
  const matches = [...text.matchAll(amountPattern)];
  const amounts = matches.filter(([, digits, magnitude, unit]) => magnitude || unit || Number(digits.replace(/[,٬]/g, "")) >= 1_000);
  if (!matches.length) return { status:"invalid" };
  if (amounts.length !== 1) return { status:"invalid" };
  const [, digits, magnitude, unit] = amounts[0];
  const rials = /^(ریال|rials?|irr)$/u.test(unit ?? "");
  const threshold = Number(digits.replace(/[,٬]/g, "")) * (scale[magnitude] ?? 1) / (rials ? 10 : 1);
  if (!(threshold >= 0.1 && threshold <= 1e12)) return { status:"invalid" };
  if (/داخل روز|درون روز|لحظه ای|در پایان|آخر هفته|روز آخر|\b(?:intraday|end of|last day|closing)\b/u.test(text)) {
    return { status:"different_event", threshold };
  }
  return { status:"ready", threshold };
}
