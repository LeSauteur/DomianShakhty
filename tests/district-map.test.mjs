import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { districtInventory, renderDistrictMap, localMapComplexes } from "../src/district-map.mjs";
import { geographicInventory, classifyListing, mapDistricts, FALLBACK_GROUPS } from "../src/map-geography.mjs";
import { filterCatalog } from "../src/catalog-pump.mjs";
import { isAvailableListing, SEARCH_CATEGORIES } from "../src/listing-search.mjs";
import { activeNewbuilds } from "../src/newbuilds.mjs";

const read = p => JSON.parse(fs.readFileSync(p,"utf8"));
const listings=read("src/data/listings.json");
const ctx={listings,href:v=>v,locations:read("src/data/locations.json"),pages:read("src/data/pages.json"),newbuilds:read("src/data/newbuilds.json"),localComplexes:fs.readdirSync("src/data/zhk").filter(f=>f.endsWith(".json")).map(f=>read("src/data/zhk/"+f))};
const dataFrom=html=>JSON.parse(html.match(/data-district-data>(.*?)<\/script>/su)[1]);
test("all available records counted exactly once; every geography and type matches catalog",()=>{
 const inventory=geographicInventory(listings), ids=inventory.flatMap(d=>d.listingIds);
 const available=listings.filter(isAvailableListing).map(l=>l.id);
 assert.deepEqual(ids.slice().sort(), available.slice().sort());
 assert.equal(ids.length,new Set(ids).size);
 assert.equal(inventory.length,mapDistricts.length+FALLBACK_GROUPS.length);
 const html=fs.readFileSync("dist/index.html","utf8");
 const data=dataFrom(html), meta=JSON.parse(html.match(/data-map-meta>(.*?)<\/script>/su)[1]);
 assert.equal(meta.totalByType.all,available.length);
 for(const d of inventory){
   assert.equal(d.count,d.listingIds.length);
   assert.equal(data[d.key].count,d.count);
   for(const type of Object.keys(SEARCH_CATEGORIES)){
     const actual=filterCatalog(listings,{district:d.key,type});
     assert.equal(actual.length,d.byType[type].count, d.key+" "+type);
     assert.equal(actual.length,data[d.key].byType[type].count);
     assert.ok(actual.every(item=>d.listingIds.includes(item.id)));
   }
 }
 assert.ok(!districtInventory(listings).find(d=>d.key==="center").listingIds.includes("dom-chistovaya-kamenolomni"));
});
test("match explicit district names, not street substrings, and fail closed on ambiguity",()=>{
 const item={...listings[0],id:"fixture",location:"shakhty"};
 assert.equal(classifyListing({...item,address:"Центр, рядом с гимназией №10"}).key,"center");
 assert.equal(classifyListing({...item,address:"г. Шахты, пос. Атюхта, ул. Центральная, 10"}).key,"other-shakhty");
 assert.equal(classifyListing({...item,address:"ХБК, Фрунзе"}).key,"other-shakhty");
 assert.equal(classifyListing({...item,address:"ул. Артёма"}).key,"other-shakhty");
 assert.equal(classifyListing({...item,location:"unspecified",address:"Артём"}).key,"unknown-geography");
 assert.equal(classifyListing({...item,location:"novoshakhtinsk",address:"Центр"}).key,"other-territories");
 const known=listings.find(l=>l.id==="shk-a27-mayakovskogo-54");
 assert.equal(classifyListing(known).key,"center");
 assert.equal(classifyListing({...known,address:"Шахты"}).key,"other-shakhty");
 assert.throws(()=>geographicInventory([item,item]),/повтор объявления/u);
});
test("sold, unverified and demonstration listings excluded, empty prices and labels",()=>{
 for(const patch of [{status:"sold"},{verified:false},{demo:true},{isDemo:true}]){
   const changed=listings.map(l=>({...l,...patch}));
   assert.ok(geographicInventory(changed).every(g=>g.count===0));
   const data=dataFrom(renderDistrictMap({...ctx,listings:changed}));
   for(const d of Object.values(data)) {
     assert.equal(d.count,0);
     assert.equal(d.cta,"Оставить запрос");
     assert.equal(d.byType.all.min,null);
     assert.equal(d.byType.all.max,null);
   }
 }
});
test("complexes and regional catalog are separate from listing total",()=>{
 const complexes=localMapComplexes(ctx);
 assert.ok(complexes.length>0);
 assert.ok(complexes.every(x=>ctx.localComplexes.some(c=>c.slug===x.slug&&c.publish===true&&c.officeSells===true&&c.confirmedAt)));
 const html=renderDistrictMap(ctx);
 const meta=JSON.parse(html.match(/data-map-meta>(.*?)<\/script>/su)[1]);
 assert.equal(meta.totalByType.all,listings.filter(isAvailableListing).length);
 assert.equal(meta.regional,activeNewbuilds(ctx.newbuilds).length);
 for(const item of ctx.localComplexes.filter(c=>c.publish!==true||c.officeSells!==true)) assert.ok(!complexes.some(c=>c.slug===item.slug));
 for(const item of complexes) assert.ok(fs.existsSync("dist/"+item.href));
});
