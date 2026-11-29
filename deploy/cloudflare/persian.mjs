export const months = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

const clock = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
  timeZone: "Asia/Tehran", year: "numeric", month: "2-digit",
});

export function persianPeriod(now) {
  const parts = Object.fromEntries(clock.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}`;
}

export function normalize(value) {
  return value.replace(/[۰-۹]/g, n => String(n.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, n => String(n.charCodeAt(0) - 1632)).replace(/٫/g, ".")
    .replace(/ك/g, "ک").replace(/[يى]/g, "ی").replace(/[\s\u200c]+/g, " ").trim();
}
