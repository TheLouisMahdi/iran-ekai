import fs from "node:fs";
import {searchNews,readDomesticArticle} from "../deploy/cloudflare/research-search.mjs";
import {failureCode} from "../deploy/cloudflare/retrieval.mjs";
const receipts=[];
for(const source of ["mehr","irna"]){
  const row={source,query:"مسکن",at:new Date().toISOString()};receipts.push(row);
  try{
    const {evidence}=await searchNews({source,query:row.query},new Date());
    row.discovery_count=evidence.length;
    if(evidence.length){
      row.lead=evidence[0];const article=await readDomesticArticle(evidence[0]);
      row.article=article.evidence[0];row.excerpt_length=article.data.excerpt.length;
    }
  }catch(error){row.error=failureCode(error);}
}
fs.writeFileSync("evidence/audit-domestic-article.json",JSON.stringify({scope:"Workstation network; real search and publisher text, no hosted synthesis",receipts},null,2)+"\n");
