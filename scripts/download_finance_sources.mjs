import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import catalog from "../data/finance/sources.json" with {type:"json"};
const base = new URL("../data/finance/snapshots/", import.meta.url);
await mkdir(base,{recursive:true});
const receiptFile = new URL("receipts.json",base);
const prior = await readFile(receiptFile,"utf8").then(JSON.parse).catch(()=>({sources:{}}));
const captured = prior.sources;
const only = new Set(process.argv.slice(2));
const selected = Object.entries(catalog).filter(([id])=>!only.size || only.has(id));
if (!selected.length) throw Error("No matching finance source IDs");
for (let offset = 0; offset < selected.length; offset += 6) {
  const group = selected.slice(offset,offset + 6);
  await Promise.all(group.map(async ([id,{url}])=>{
    try {
      const r=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:"follow",headers:{"User-Agent":"iran-ekai-educational-library/1.0"}});
      if (new URL(r.url).protocol !== "https:") throw Error("non-HTTPS final URL");
      const mime = r.headers.get("content-type") ?? "";
      if(!r.ok || !/^(?:application\/pdf|text\/html)\b/i.test(mime)) throw Error("HTTP or MIME " + r.status);
      const limit=18*1024*1024;
      const parts=[];
      let length=0;
      for await (const part of r.body) {
        length+=part.length;
        if(length>limit) throw Error("source too large");
        parts.push(part);
      }
      const input=Buffer.concat(parts);
      if(mime.startsWith("application/pdf") && input.subarray(0,5).toString()!=="%PDF-") throw Error("invalid PDF");
      const name=id+(mime.startsWith("application/pdf")?".pdf":".html");
      await writeFile(new URL(name,base),input);
      captured[id]={retrieved_at:new Date().toISOString(),status:"downloaded",file:name,bytes:length,mime,actual_url:r.url,sha256:createHash("sha256").update(input).digest("hex")};
    } catch(e){ captured[id]={retrieved_at:new Date().toISOString(),status:"unavailable",reason:e.cause?.code ?? e.message}; }
  }));
}
const receipt={retrieved_at:new Date().toISOString(),sources:Object.fromEntries(Object.keys(catalog).filter(id=>captured[id]).map(id=>[id,captured[id]]))};
await writeFile(receiptFile,JSON.stringify(receipt,null,2)+"\n");
for(const [id,item] of Object.entries(receipt.sources))console.log(id,item.status,item.bytes??item.reason);
