// The source reports per-unit prices in tomans. Quantities are multiples of that unit.
// The fixed subset excludes the mixed oil unit, the milk mass/volume ambiguity,
// and two series with inconsistent price-to-quantity arithmetic mid-series.
export const foods = {
  chicken: { fa:"مرغ", en:"Chicken", qty:2, match:/مرغ|chicken|poultry/u },
  eggs: { fa:"تخم‌مرغ", en:"Eggs", qty:1, match:/تخم ?مرغ|eggs?/u },
  rice: { fa:"برنج (میانگین ایرانی و خارجی)", en:"Rice (domestic/imported mean)", qty:2, match:/برنج|rice/u },
  meat: { fa:"گوشت قرمز (میانگین گوسفند و گوساله)", en:"Red meat (lamb/beef mean)", qty:1, match:/گوشت(?! مرغ)|red meat|beef|lamb/u },
  sugar: { fa:"قند و شکر", en:"Sugar & sugar cubes", qty:0.5, match:/قند|شکر|sugar/u },
  cheese: { fa:"پنیر", en:"Cheese", qty:0.8, pack:500, match:/پنیر|cheese/u },
  pulses: { fa:"حبوبات (میانگین پنج نوع)", en:"Pulses (five-type mean)", qty:1.2, match:/حبوبات|pulses|legumes/u },
  yogurt: { fa:"ماست", en:"Yogurt", match:/ماست|yogh?urt/u },
  pasta: { fa:"ماکارونی", en:"Pasta", pack:500, match:/ماکارونی|ماکارانی|pasta|macaroni/u },
  milk: { fa:"شیر (وزن گزارش)", en:"Milk (reported mass)", match:/شیر|milk/u },
  oil: { fa:"روغن (میانگین مایع و جامد)", en:"Oil (liquid/solid mean)", match:/روغن|cooking oil|edible oil/u },
};

// This separate chart contains year-on-year rates, not levels or product SKUs.
export const packaged = {
  liquid: { fa:"روغن مایع", en:"Liquid cooking oil", match:/روغن مایع|liquid (?:cooking )?oil/u },
  mayo: { fa:"سس مایونز", en:"Mayonnaise", match:/مایونز|mayonnaise/u },
  paste: { fa:"رب گوجه فرنگی", en:"Tomato paste", match:/رب(?: گوجه(?: فرنگی)?)?|tomato paste/u },
  tuna: { fa:"کنسرو ماهی تن", en:"Canned tuna", match:/کنسرو ماهی|تن ماهی|tuna/u },
  tea: { fa:"چای خارجی بسته‌ای", en:"Packaged imported tea", match:/چای خارجی|imported tea/u },
  soda: { fa:"نوشابه گازدار", en:"Carbonated drinks", match:/نوشابه|soda|soft drinks?/u },
};
