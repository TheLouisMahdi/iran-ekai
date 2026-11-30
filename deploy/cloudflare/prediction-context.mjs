import events from "../../data/phase02/iran-events.json" with {type:"json"};
import { download } from "./retrieval.mjs";

const affected={usd:"USD_IR",usdt:"USDT_IR", "gold-18k":"GOLD_IR"};
const verifiedStatuses = new Set(["primary_announcement_verified", "secondary_publication_verified", "official_day_verified"]);
export function eventContext(target,cutoff,catalog=events) {
  const records=new Map();
  for(const event of catalog){
    if(!event.variables?.includes(affected[target]) || !verifiedStatuses.has(event.verification)) continue;
    const available=(event.supporting ?? []).filter(s=>Date.parse(s.observed_at)<=cutoff && /^https:\/\//.test(s.url));
    if(!available.length)continue;
    const known=available.map(s=>s.observed_at).sort()[0];
    const announced=event.announced_at??event.announced_date;
    if(!(Date.parse(announced)<=cutoff))continue;
    records.set(event.id,{id:event.id,category:event.category,announced,effective:event.effective_at??event.effective_date??null,
      known_at:known,sources:available.map(s=>({url:s.url,authority:s.authority})),verification:event.verification,
      variables:event.variables,expectation:null,surprise:null,impact:null,limitations:event.limitations});
  }
  return [...records.values()].sort((a,b)=>b.known_at.localeCompare(a.known_at));
}

const ticker="https://api.exchange.coinbase.com/products/USDT-USD/ticker";
export function referenceValuation(local,global,now) {
  const domestic=Date.parse(local?.publisher_updated_at),foreign=Date.parse(global?.time);
  const usd=Number(global?.price),bid=Number(global?.bid),ask=Number(global?.ask);
  if(!local || local.unit!=="IRT" || local.source!=="nerkhara" || local.kind!=="indicative" || local.stale!==false ||
     !(local.value>0 && Number.isFinite(local.value)) || ![usd,bid,ask,local.value*usd].every(n=>Number.isFinite(n) && n>0) || ask<bid ||
     ![domestic,foreign].every(t=>Number.isFinite(t)&&t<=now&&now-t<=15*60000) ||
     Math.abs(domestic-foreign)>5*60000) return {status:"unavailable",reason:"missing_stale_or_unaligned_legs"};
  return {status:"indicative_only",value:local.value*usd,unit:"toman/USDT",domestic_time:local.publisher_updated_at,
    international_time:global.time,USDT_USD:usd,USD_toman:local.value,international_spread_usd:ask-bid,
    trading_permission:"unknown",executable:false,fees_and_transfers:"unknown"};
}
export async function indicativeTether(market) {
  const bytes=await download(ticker,16384,5000,/^application\/json\b/i);
  return referenceValuation(market.quotes.usd,JSON.parse(new TextDecoder().decode(bytes)),Date.now());
}
