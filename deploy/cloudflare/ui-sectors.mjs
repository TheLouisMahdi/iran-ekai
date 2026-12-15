import {items,categories,sources,itemName,unitLabel,scenarioSource} from "./sector-catalog.mjs";
import {initialEconomy,captureDate,feedStatus,frameExample,move} from "./sectors.mjs";
import {number,percent} from "./food.mjs";
import {escape,tableRegion} from "./ui-table.mjs";

export function sectorPanels(lang,data=initialEconomy) {
  const fa=lang==="fa", t=(a,b)=>fa?a:b;
  const definitions={
    materials:t("میلگرد، تیرآهن و ورق از بازار تهران، سیمان و قیر از بورس کالا","Steel from the Tehran market, cement and bitumen from the commodity exchange"),
    housing:t("میانهٔ قیمت درخواستی هر متر مربع آپارتمان · قیمت معامله در دسترس نیست","Median asking price per m² of apartment listings · no sale prices"),
    cars:t("قیمت بازار خودروی صفر به تفکیک تیپ و سال مدل","New-car market estimates by trim and model year"),
  };
  return Object.entries(categories).map(([key,category])=>{
    const feeds=category.feeds.map(feed=>{
      const snapshot=data.feeds[feed];
      const subtitle=feed==="cities"?t("شهرها","Cities"):feed==="neighborhoods"?t("محله‌های منتخب تهران","Selected Tehran neighborhoods"):category[lang];
      const headers=[key==="housing"?subtitle:t("قلم","Item"),key==="housing"?t("آگهی","Listings"):key==="cars"?t("مدل","Year"):t("واحد","Unit"),
        t("تومان","Tomans"),...(key==="materials"?[t("تاریخ نرخ","Quote date")]:[]),t("۱ روز","1d"),t("۷ روز","7d"),t("۳۰ روز","30d")];
      const rows=Object.entries(items[feed]).map(([id,item])=>{
        const row=snapshot.values[id];
        const detail=key==="cars"?String(row?.modelYear??"—"):key==="housing"?number(row?.offers,lang):unitLabel(feed,item,lang);
        const retained=row?.retained_at?`<small>${t("دریافت قبلی","Retained")} · ${captureDate(row.retained_at,lang)}</small>`:"";
        return `<tr><th scope="row">${itemName(item,lang)}${retained}</th>
          <td>${detail}</td><td class="table-price"><bdi>${number(row?.price,lang)}</bdi></td>
          ${key==="materials"?`<td><bdi>${escape(row?.date??"—")}</bdi></td>`:""}
          ${[1,7,30].map(n=>`<td><bdi dir="ltr">${percent(move(snapshot,id,n),lang)}</bdi></td>`).join("")}</tr>`;
      });
      return `<p><a href="${sources[feed].url}">${sources[feed].name}</a> · ${t("زمان دریافت","Captured")} <bdi>${captureDate(snapshot.retrieved_at,lang)}</bdi> · ${escape(feedStatus(data,feed,lang))}</p>
        ${tableRegion(subtitle,`<table><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`)}`;
    }).join("");
    return `<section class="food-panel sector" data-sector="${key}"><h3>${category[lang]}</h3><p>${definitions[key]}</p>${feeds}
      ${key==="materials"?`<aside>${frameExample(data.feeds.materials,lang)} <a href="${scenarioSource.url}">${t("مبنای مقادیر","Assumptions")}</a></aside>`:""}
      <p>${t("درصدها نسبت به قیمت ثبت‌شده در همان تعداد روز قبل هستند. خط تیره یعنی سابقهٔ قابل مقایسه نداریم.","Changes use the exact prior calendar day shown. A dash means no comparable observation.")}</p></section>`;
  }).join("");
}
