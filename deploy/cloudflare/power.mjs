import { foods } from "./food-catalog.mjs";
import { basket } from "./food.mjs";
import { offsetMonth } from "./power-index.mjs";

const valid = n => Number.isFinite(n) && n > 0;
export const allowedMoney = n => valid(n) && n<=1e15;
export function rangeOf(rows,key) {
  if (!rows.length || rows.some(x=>!Number.isFinite(x[key]))) return null;
  const sum=rows.reduce((s,r)=>s+r[key],0);
  return {min:rows.reduce((a,b)=>a[key]<=b[key]?a:b),max:rows.reduce((a,b)=>a[key]>=b[key]?a:b),
    count:rows.length,mean:sum/rows.length,sum};
}
function adjusted(amount,ratio) {
  if (!valid(ratio) || !valid(amount/ratio) || !valid(amount*ratio)) throw Error("range");
  const real=amount/ratio;
  return {real,loss:amount-real,lossPct:100*(1-1/ratio),replacement:amount*ratio};
}
export function monthsBetween(from,to) {
  offsetMonth(from,0);
  offsetMonth(to,0);
  return 12*(+to.slice(0,4)-from.slice(0,4))+(+to.slice(-2)-from.slice(-2));
}

// Amounts are tomans. Inflation is measured from t=0 to each due month.
// The payment already includes the contractual interest. No second deduction.
export function power({amount,payment,from,to,months,rate,frequency="annual",basis="national"},history={},food=[]) {
  if (!allowedMoney(amount) || (payment!=null && !allowedMoney(payment))) throw Error("amount");
  const simulated=rate!=null;
  const count=simulated?months:monthsBetween(from,to);
  if (!Number.isInteger(count) || count<1 || count>360) throw Error("months");
  if (simulated && (!Number.isFinite(rate) || !["annual","monthly"].includes(frequency) ||
      rate<=-100 || rate>(frequency==="annual"?1000:100))) throw Error("rate");
  if (!["national","basket"].includes(basis)) throw Error("basis");
  const table=new Map(food.map(r=>[r.period,r]));
  const level=p=>basis==="basket"?basket(table.get(p)?.prices):history[p]?.index;
  const first=simulated?1:level(from);
  const last=simulated?1:level(to);
  if (!valid(first) || !valid(last)) throw Error("coverage");
  const rows=[];
  for(let i=1;i<=count;i++) {
    const period=simulated?null:offsetMonth(from,i);
    const index=simulated?(1+rate/100)**(i/(frequency==="annual"?12:1)):level(period);
    if (!valid(index)) {
      if (payment!=null || simulated) throw Error("coverage");
      continue;
    }
    const ratio=index/first;
    const value=adjusted(payment??amount,ratio);
    rows.push({period,i,index,ratio,...value});
  }
  const end=rows.at(-1);
  const cash=adjusted(amount,end.ratio);
  const startFood=simulated?null:table.get(from), endFood=simulated?null:table.get(to);
  const compare=(a,b)=>valid(a)&&valid(b)?adjusted(amount,b/a):null;
  const items=[];
  for(const id of Object.keys(foods)) {
    const entry=compare(startFood?.prices[id],endFood?.prices[id]);
    if (entry) items.push({id,...entry});
  }
  items.sort((a,b)=>a.loss-b.loss);
  const sources=simulated||basis==="basket"?[]:[...new Set([from,...rows.map(r=>r.period)])].map(p=>history[p]);
  return {amount,payment,from,to,count,basis,simulated,rate,frequency,rows,cash,
    schedule:payment==null?null:rangeOf(rows,"real"), nominalTotal:payment==null?null:payment*count,
    items,lossRange:rangeOf(items,"loss"),basket:compare(basket(startFood?.prices),basket(endFood?.prices)),
    usd:compare(startFood?.usd?.mean,endFood?.usd?.mean),
    secondary:sources.some(s=>!s.original),sources:[...new Map(sources.map(s=>[s.url,s])).values()]};
}
