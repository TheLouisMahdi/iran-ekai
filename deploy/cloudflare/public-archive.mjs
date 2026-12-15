import baseline from "./sector-seed.json" with {type:"json"};
import foodSeed from "./food-seed.json" with {type:"json"};
import {collectSector,verifyHousing} from "./sector-source.mjs";
import {collectFood} from "./food-source.mjs";
import {items} from "./sector-catalog.mjs";
import {failureCode} from "./retrieval.mjs";
import {tehranDay} from "./market-quotes.mjs";

const dayMs=86400000;
const tasks={materials:["materials"],cars:["cars"],housing:["neighborhoods","cities"],food:[]};
const dateBefore=(day,n)=>new Date(Date.parse(day)-n*dayMs).toISOString().slice(0,10);

export function mergeFood(prior,next) {
  const last=next.observations.at(-1);
  if (!last || last.period<prior.observations.at(-1).period) throw Error("food_period_regressed");
  if (Object.keys(last.conflicts).length) throw Error("food_release_incomplete");
  const rows=new Map(prior.observations.map(r=>[r.period,r]));
  for (const row of next.observations) {
    const old=rows.get(row.period);
    rows.set(row.period,{...row,usd:row.usd??old?.usd??null,
      yoy:Object.keys(row.yoy).length?row.yoy:old?.yoy??{}});
  }
  return {...next,observations:[...rows.values()].sort((a,b)=>a.period.localeCompare(b.period)).slice(-24)};
}

export function acceptSector(prior,next) {
  const values={...next.values}, retained=[];
  for (const [id,old] of Object.entries(prior?.values??{})) {
    const row=values[id];
    if (!row || (old.date && row.date<old.date) || row.modelYear<old.modelYear) {
      values[id]={...old,retained_at:old.retained_at??prior.retrieved_at};
      retained.push(id);
    }
  }
  if (retained.length===Object.keys(values).length) throw Error("no_usable_update");
  return {...next,values,retained};
}

export class PublicEconomy {
  constructor(ctx) {
    this.storage=ctx.storage;
    this.jobs=new Map();
  }
  async fetch(request) {
    const path=new URL(request.url).pathname;
    if (request.method==="GET" && path==="/snapshot") return Response.json(await this.snapshot());
    const task=path.split("/").at(-1);
    const slot=Number(request.headers.get("x-scheduled-at"));
    if (request.method!=="POST" || (task!=="tick" && !Object.hasOwn(tasks,task)) || !Number.isSafeInteger(slot) || slot<=0)
      return new Response(null,{status:404});
    if (task==="tick") {
      const checks=await this.storage.get(Object.keys(tasks).map(name=>"check:"+name));
      const due=Object.keys(tasks).filter(name=>{
        const last=checks.get("check:"+name);
        const hours=last?.status==="unavailable"?1:{materials:4,cars:4,housing:12,food:24}[name];
        return !last || slot-last.slot>=hours*3600000;
      });
      // Separate DO invocations give each publisher its own failure boundary.
      return Response.json(due);
    }
    if (!this.jobs.has(task)) this.jobs.set(task,this.refresh(task,slot).finally(()=>this.jobs.delete(task)));
    return Response.json(await this.jobs.get(task));
  }
  async refresh(task,slot,read=collectSector,readFood=collectFood) {
    const key="check:"+task;
    const previous=await this.storage.get(key);
    if (previous?.slot>=slot) return previous;
    const check={slot,status:"ok"};
    try {
      const updates={};
      if (task==="food") {
        const old=await this.storage.get("food")??foodSeed;
        const release=await readFood(old);
        const next=mergeFood(old,release);
        const latest=release.observations.at(-1);
        if (!latest.usd || !Object.keys(latest.yoy).length) check.status="partial";
        updates.food=next;
        if (JSON.stringify(next.observations)!==JSON.stringify(old.observations))
          updates["food-version:"+old.levels.retrieved_at]=old;
      } else {
        const feeds=tasks[task];
        const records={};
        for (const feed of feeds) records[feed]=await read(feed);
        if (task==="housing") verifyHousing(records.cities,records.neighborhoods);
        for (const feed of feeds) {
          const prior=await this.storage.get(feed)??baseline[feed];
          const record=acceptSector(prior,records[feed]);
          const day=tehranDay(Date.parse(record.retrieved_at));
          if (record.retained.length || Object.keys(record.values).length<Object.keys(items[feed]).length) check.status="partial";
          updates[feed]=record;
          // Keep each capture and an index of the most recent successful sample per day.
          updates["capture:"+feed+":"+record.retrieved_at]=record;
          updates["day:"+feed+":"+day]=record;
        }
      }
      check.checked_at=new Date().toISOString();
      await this.storage.put({...updates,[key]:check});
    } catch (error) {
      check.status="unavailable";
      check.reason=failureCode(error);
      check.checked_at=new Date().toISOString();
      await this.storage.put(key,check);
    }
    return check;
  }
  async snapshot() {
    const keys=[...Object.keys(items),"food",...Object.keys(tasks).map(k=>"check:"+k)];
    const current=await this.storage.get(keys);
    const feeds={}, checks={};
    for (const task of Object.keys(tasks)) {
      checks[task]=current.get("check:"+task)??{status:"baseline"};
      for (const feed of tasks[task]) {
        const latest=current.get(feed)??baseline[feed];
        const day=tehranDay(Date.parse(latest.retrieved_at));
        const windows=[1,7,30];
        const history=await this.storage.get(windows.map(n=>"day:"+feed+":"+dateBefore(day,n)));
        const prior={};
        for (const n of windows) {
          const date=dateBefore(day,n);
          const sample=history.get("day:"+feed+":"+date);
          if (sample) prior[n]=sample;
        }
        feeds[feed]={...latest,prior};
      }
    }
    return {feeds,checks,food:current.get("food")??foodSeed};
  }
}
