export function cpiRows(lang, observation) {
  const fa = lang === "fa";
  const labels = fa ? ["شاخص قیمت مصرف‌کننده", "تورم ماهانه (درصد)", "تورم نقطه‌به‌نقطه (درصد)", "تورم دوازده‌ماهه (درصد)"]
    : ["Consumer price index", "Monthly inflation (%)", "Year-on-year inflation (%)", "Twelve-month inflation (%)"];
  const values = [observation.index, observation.monthly_percent, observation.year_on_year_percent, observation.twelve_month_percent];
  const format = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return labels.map((label, i) => `<tr><th scope="row">${label}</th><td><bdi>${format.format(Number(values[i]))}</bdi></td></tr>`).join("");
}
