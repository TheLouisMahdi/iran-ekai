import { monthName } from "./food.mjs";
import { sectorPanels } from "./ui-sectors.mjs";
import { foodPanel } from "./ui-food.mjs";
import { cpiRows } from "./ui-cpi-rows.mjs";
import { captureDate } from "./sectors.mjs";

export const api="https://iran-ekai-public-assistant.poimu80.workers.dev";
const lang=document.documentElement.lang;
const fa=lang==="fa";
const t=(a,b)=>fa?a:b;
let pending, revision;
export async function publicJson(path) {
  const res=await fetch(api+path,{redirect:"error",credentials:"omit",signal:AbortSignal.timeout(9000)});
  if (!res.ok) throw Error("data_unavailable");
  return res.json();
}
const parse=html=>new DOMParser().parseFromString(html,"text/html").body;
const labels={
  ok:t("دریافت شد","Received"),baseline:t("نسخهٔ ذخیره‌شده","Saved release"),
  unavailable:t("دریافت ناموفق","Check failed"),partial:t("دریافت ناقص","Partial"),
};
async function updateEconomy() {
  const panel=document.querySelector("#market-quotes");
  const notice=document.querySelector("[data-economic-status]");
  try {
    const data=await publicJson("/api/economy");
    const food=data.food;
    if (!food.observations.length || !food.observations.every(r=>/^14\d\d-(0[1-9]|1[0-2])$/.test(r.period))) throw Error("invalid_release");
    const token=JSON.stringify(data.checks);
    if (panel && token!==revision) {
      const menu=panel.querySelector("[data-food-month]");
      const value=menu.selectedIndex>0?menu.value:null;
      const root=panel.querySelector("[data-economic-panels]");
      const open=Array.from(root.querySelectorAll("details[open]"),e=>e.querySelector("summary").textContent);
      const body=parse(foodPanel(lang,food)+sectorPanels(lang,data));
      root.replaceChildren(...body.children);
      const select=panel.querySelector("[data-food-month]");
      if (value && food.observations.some(r=>r.period===value)) select.value=value;
      panel.dispatchEvent(new Event("prices-updated"));
      for (const d of root.querySelectorAll("details")) {
        if (!d.closest("[hidden]") && open.includes(d.querySelector("summary").textContent)) d.open=true;
      }
    }
    revision=token;
    for (const [name,check] of Object.entries(data.checks)) {
      const target=document.getElementById("check-"+name);
      if (target) target.textContent=labels[check.status]+(check.checked_at?" · "+captureDate(check.checked_at,lang):"");
    }
    if (notice) notice.textContent=t("پایش خوراکی‌ها","Food check")+" · "+labels[data.checks.food.status]+
      (data.checks.food.checked_at?" · "+captureDate(data.checks.food.checked_at,lang):"");
  } catch {
    if (notice) notice.textContent=t("ارتباط با آرشیو برقرار نشد. آخرین دادهٔ موجود نمایش داده می‌شود.",
      "Archive unavailable. Showing last available data.");
  }
}
async function updateCpi() {
  const root=document.querySelector("[data-cpi]");
  if (!root) return;
  const status=root.querySelector("[data-cpi-status]");
  try {
    const {latest,republication,last_attempt}=await publicJson("/official-cpi.json");
    const secondary=republication && republication.period>latest.period;
    const row=secondary?republication:latest;
    const url=new URL(row.source_url);
    if (!["https://www.mehrnews.com","https://amar.org.ir","https://www.amar.org.ir"].includes(url.origin)) throw Error("invalid_cpi_source");
    const link=root.querySelector("a");
    link.href=url.href;
    link.textContent=secondary?t("بازنشر خبرگزاری مهر","Mehr republication"):t("سند اصلی مرکز آمار","Original SCI release");
    root.querySelector("p").textContent=(secondary?t("مهر به نقل از مرکز آمار","Mehr via SCI"):t("مرکز آمار ایران","SCI"))+
      " · "+monthName(row.period,lang)+(row.base_year?" · "+t("سال پایه ","Base ")+row.base_year:"");
    status.textContent=last_attempt?t("بررسی ","Checked ")+captureDate(last_attempt.checked_at,lang)+
      (last_attempt.status==="unavailable"?t(" · دریافت مستقیم ناموفق"," · direct check failed"):""):labels.baseline;
    const table=parse("<table><tbody>"+cpiRows(lang,row)+"</tbody></table>");
    root.querySelector("table").replaceWith(table.querySelector("table"));
  } catch {status.textContent=labels.unavailable;}
}
function update() {
  if (document.hidden || pending) return;
  pending=Promise.all([updateEconomy(),updateCpi()]).finally(()=>{pending=null;});
}
export function watchEconomy() {
  update();
  setInterval(update,600000);
  document.addEventListener("visibilitychange",update);
}
