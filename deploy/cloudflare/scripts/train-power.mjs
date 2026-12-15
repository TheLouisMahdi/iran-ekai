import {writeFileSync} from "node:fs";
import {features,classify} from "../power-intent.mjs";

// Handwritten examples only. No private messages or production logs.
const train={
  cash:[
    "پولم چقدر بی ارزش شده","پول من چقدر ارزشش کم شده","افت قدرت خرید پول نقد","ارزش واقعی پول من از مهر تا آبان",
    "پارسال پنجاه میلیون داشتم الان چقدر می ارزه","صد میلیون اون موقع الان چند میشه","ضرر نگهداری پول با گرونی کالاها",
    "قدر خرید حقوقم چقدر افت کرده","ارزش پول با تورم","امروز معادل پول اون روز چقدره","ارزش پولم آب رفته",
    "خرید با همون پول چقدر کمتر شده","پول نقد نسبت به تورم چقدر از دست داده","پول داشتم ارزشش نسبت به پارسال چنده",
    "افت ارزش پس اندازم در چند ماه","کمترین و بیشترین کاهش ارزش پول","اثر گرانی روی پس انداز","قدرت خرید با تورم سالانه",
    "how much purchasing power did I lose","inflation adjusted savings","what is my cash worth today","value of my money after inflation",
    "real value of my salary","how much less does my money buy","decline in purchasing power","cash erosion in real terms",
  ],
  loan:[
    "ارزش واقعی قسط وام","هر ماه قسط وام میدم","پنجاه میلیون وام گرفتم ماهی یک میلیون","وام و اقساط ماهانه",
    "با تورم اقساط وام چقدر می ارزه","قسط دوم چقدر میشه","ارزش واقعی بازپرداخت ماهانه","قسطش ماه دوم چقدر ارزش داره",
    "قسط اول و قسط آخر به قیمت ثابت","قسط های ثابت با تورم چقدر آب میرن","ارزش زمانی پرداخت های وام","ارزش اقساطم با تورم",
    "بدهی قسطی من چقدر سبک شده","ارزش حقیقی اقساط","اثر تورم روی اقساط ثابت","هر قسط امروز چند می ارزد",
    "قسط وام بعد چند ماه با تورم","ارزش واقعی پرداخت وام","inflation adjusted monthly installments","real loan payments",
    "loan repayment after inflation","monthly payment in base month money","real cost of fixed instalments","loan installment value",
    "inflation and debt repayments","how much is my monthly installment worth",
  ],
  other:[
    "قیمت ها چقدر تغییر کردند","دلار چند تومنه","تورم ماهانه ایران","تورم سالانه چقدره","ارزش دلاری پول یک ماه پیش",
    "از اردیبهشت تا آبان سبد خوراکی چقدر تغییر کرد","پیش بینی ماه بعد طلا","قیمت ماشین و مسکن","ارزش دلاری دستمزد روزانه",
    "با پنجاه میلیون چند دلار میخرم","پیش بینی نرخ ارز","قیمت امروز سکه","نرخ سود وام مسکن چیست","قسط ماشین چنده",
    "نرخ تورم مرکز آمار","دلار و تتر چندند","ارزش بازار سهام","قیمت مرغ در مهر","دو میلیون تومان چند ریال میشه",
    "خرید آپارتمان در تهران","تورم خوراکی ها","قیمت های واقعی خودرو","ماه قبل دلار چقدر بود","قیمت برنج با تورم",
    "what is the inflation rate","price of gold next month","dollar prices today","loan interest rate","what are grocery prices",
    "convert rials to tomans","food inflation in Iran","exchange rate prediction","value in dollars last month",
  ],
};
export const validation={
  cash:["پولم از خرداد چقدر آب شده","کاهش قدرت خرید پنجاه میلیون تومان","ارزش واقعی پس انداز من","قدرت خریدم چقدر کم شده","lost purchasing power of my cash","my savings in real terms","پول نقد چقدر ارزشش افت کرده","ارزش امروز پول قبلی من"],
  loan:["وام گرفتم اقساطم چقدر می ارزه","قسط هام با گرونی چه ارزشی دارن","ارزش قسط ماه دوم","اقساط ماهانه به قیمت روز دریافت وام","real value of each loan instalment","monthly repayment adjusted for inflation","قسط وام با تورم چند میشه","هزینه واقعی قسط های من"],
  other:["قیمت هر متر در کرج","دلار فردا چنده","تورم خرداد چقدر بود","قیمت مرغ در آبان","تغییرات سبد خوراکی و ارز","gold forecast","inflation in Tehran","current car prices"],
};
const labels=Object.keys(train);
const data=labels.flatMap((label,i)=>train[label].map(text=>({i,x:features(text)})));
const weights=Object.fromEntries(data.flatMap(r=>r.x).map(x=>[x,labels.map(()=>0)]));
const bias=labels.map(()=>0);
for (let epoch=0;epoch<100;epoch++) {
  for(let j=0;j<data.length;j++) {
    const {i,x}=data[(j*37+epoch)%data.length];
    const norm=Math.sqrt(x.length);
    const logits=bias.map((b,c)=>b+x.reduce((s,k)=>s+weights[k][c],0)/norm);
    const scale=logits.reduce((s,n)=>s+Math.exp(n),0);
    logits.forEach((v,c)=>{
      const step=0.45*((c===i?1:0)-Math.exp(v)/scale);
      bias[c]+=step*0.1;
      for (const k of x) weights[k][c]+=step/norm;
    });
  }
}
const model=JSON.parse(JSON.stringify({version:1,labels,bias,weights},(k,v)=>typeof v==="number"?+v.toFixed(5):v));
let correct=0,total=0;
for (const [label,examples] of Object.entries(validation)) for (const input of examples) {
  const result=classify(input,model);
  total++;
  if (result.label===label) correct++;
  else console.log(input,label,result.label);
}
console.log({train:data.length,correct,total});
writeFileSync(new URL("../power-model.json",import.meta.url),JSON.stringify({...model,evaluation:{train:data.length,correct,total}})+"\n");
