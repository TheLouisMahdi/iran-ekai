import { normalize } from "./persian.mjs";

// Character trigrams handle Persian suffixes, colloquial forms and spacing.
export function features(text) {
  const words=normalize(text.toLowerCase()).replace(/[^\p{L} ]/gu," ").split(/ +/).filter(Boolean);
  const tokens=new Set();
  for(const word of words) {
    const padded="^"+word+"$";
    for(let i=0;i+2<padded.length;i++) tokens.add(padded.slice(i,i+3));
  }
  return [...tokens];
}
export function classify(text,model) {
  const used=features(text).filter(t=>Object.hasOwn(model.weights,t));
  const scores=model.bias.slice();
  for(const t of used) model.weights[t].forEach((v,i)=>scores[i]+=v/Math.sqrt(used.length));
  const best=Math.max(...scores);
  return {label:model.labels[scores.indexOf(best)],margin:best-scores.sort((a,b)=>b-a)[1]};
}
