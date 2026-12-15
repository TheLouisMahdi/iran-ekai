export const sources = {
  materials:{name:"ArzNab", url:"https://arznab.com/building-materials"},
  neighborhoods:{name:"MaskanHub · Tehran", url:"https://maskanhub.com/shahr/تهران"},
  cities:{name:"MaskanHub", url:"https://maskanhub.com/shahr"},
  cars:{name:"Car.ir", url:"https://car.ir/prices"},
};
export const scenarioSource = {name:"Tindex · quantities",url:"https://tindex.app/housing/construction-cost/"};
export const categories = {
  materials:{fa:"مصالح ساخت", en:"Construction", feeds:["materials"]},
  housing:{fa:"مسکن", en:"Housing", feeds:["cities","neighborhoods"]},
  cars:{fa:"خودرو", en:"Cars", feeds:["cars"]},
};
export const items = {
  materials:{
    rebar:{fa:"میلگرد ۱۴",en:"14 mm rebar",code:"STEEL_MILGRD_14",match:/میلگرد|rebar/},
    beam:{fa:"تیرآهن ۱۴",en:"IPE 14 beam",code:"STEEL_TIRAHN_14",match:/تیر ?آهن|beam/},
    cement:{fa:"سیمان تیپ ۲ (۴۲۵) پاکتی",en:"Type 2 bagged cement (42.5)",code:"CEMENT_TIP_2_425_PAKTI",ton:true,match:/سیمان|cement/},
    sheet:{fa:"ورق سیاه ۳ میل",en:"Hot rolled sheet 3 mm",code:"STEEL_VRGH_SIAH_3_MIL",match:/ورق|sheet/},
    bitumen:{fa:"قیر ۶۰/۷۰",en:"Bitumen 60/70",code:"BITUMEN_60_70",match:/قیر|bitumen/},
  },
  neighborhoods:{
    zaferanieh:{fa:"زعفرانیه",en:"Zaferanieh"},
    shahrak:{fa:"شهرک غرب",en:"Shahrak-e Gharb"},
    saadat:{fa:"سعادت‌آباد",en:"Saadat Abad"},
    gisha:{fa:"گیشا",en:"Gisha"},
    yousef:{fa:"یوسف آباد",en:"Yousef Abad"},
  },
  cities:{
    tehran:{fa:"تهران",en:"Tehran"},
    karaj:{fa:"کرج",en:"Karaj"},
    pardis:{fa:"پردیس",en:"Pardis"},
    parand:{fa:"پرند",en:"Parand"},
    mashhad:{fa:"مشهد",en:"Mashhad"},
    shiraz:{fa:"شیراز",en:"Shiraz"},
    tabriz:{fa:"تبریز",en:"Tabriz"},
    isfahan:{fa:"اصفهان",en:"Isfahan"},
  },
  cars:{
    peugeot:{fa:"پژو ۲۰۷ TU3",en:"Peugeot 207 TU3",match:/\b207\b|پژو/},
    soren:{fa:"سورن پلاس",suffix:"مخزن ۷۵ لیتری",en:"Soren Plus 75 L",match:/سورن|soren/},
    dena:{fa:"دنا پلاس توربو اتوماتیک",en:"Dena Plus Turbo AT",match:/دنا|dena/},
    tara:{fa:"ایران خودرو تارا اتوماتیک V4",en:"Tara V4 AT",match:/تارا|tara/},
    saina:{fa:"ساینا S",en:"Saina S",match:/ساینا|saina/},
    shahin:{fa:"شاهین دنده ای",en:"Shahin manual",match:/شاهین|shahin/},
  },
};
export function itemName(item,lang) {
  return item[lang]+(lang==="fa" && item.suffix ? " · "+item.suffix : "");
}
export function unitLabel(feed,item,lang) {
  const fa=lang==="fa";
  if (feed==="cars") return fa?"دستگاه":"vehicle";
  if (feed==="materials") return item.ton ? (fa?"تن":"tonne") : (fa?"کیلوگرم":"kg");
  return fa?"متر مربع":"m²";
}
