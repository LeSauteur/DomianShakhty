import { test, expect } from "@playwright/test";
import { mapDistricts, geographicInventory } from "../src/map-geography.mjs";
import { filterCatalog } from "../src/catalog-pump.mjs";
import { listings } from "./helpers/browser-inventory.mjs";

test("map selects districts with keyboard and touch, no external map runtime",async({page})=>{
 const errors=[],requests=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",r=>requests.push(r.url()));
 await page.goto("");
 const place=page.locator('[data-map-place]');
 await expect(page.locator('.district-map__detail')).toBeHidden();
 await place.selectOption('hbk');
 await expect(page.locator('.district-map__detail')).toBeVisible();
 await expect(page.locator("[data-district-name]")).toHaveText("ХБК");
 const kamen=page.locator('.district-map__pin[data-district="kamen"]');
 await kamen.focus();await page.keyboard.press("Enter");
 await expect(page.locator("[data-district-name]")).toHaveText("Каменоломни");
 await expect(kamen).toHaveAttribute("aria-pressed","true");
 await page.setViewportSize({width:375,height:812});

 await place.selectOption('ayuta');
 await expect(page.locator("[data-district-name]")).toHaveText("Аюта");
 for(const pin of await page.locator(".district-map__pin").all()){
   const box=await pin.boundingBox();expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);
   await pin.focus();await page.keyboard.press("Enter");await expect(pin).toHaveAttribute("aria-pressed","true");
 }
 await place.selectOption('ayuta');
 await page.locator("[data-district-cta]").click();
 await expect(page.locator('[data-home-request-builder] select[name="requestLocation"]')).toHaveValue("Аюта");
 expect(requests.filter(u=>/main-hero-|tile\.|leaflet|mapbox|openstreetmap/u.test(u))).toEqual([]);
 expect(errors).toEqual([]);
});
test("all areas and types link to matching inventory with no reload on map filter change",async({page})=>{
 for(const key of ["hbk","other-shakhty","other-territories","unknown-geography"]){
   await page.goto("/#district="+key);
   await page.locator('[data-map-type]').selectOption('apartments');
   await expect(page.locator("[data-district-count]")).toHaveText(new RegExp("^"+filterCatalog(listings,{district:key,type:"apartments"}).length+" "));
   await page.locator("[data-district-links] a").first().click();
   await expect(page).toHaveURL(new RegExp("district="+key+"&type=apartments"));
   const expected=filterCatalog(listings,{district:key,type:"apartments"});
   await expect(page.locator("[data-product-card]:visible")).toHaveCount(expected.length);
 }
});
test("newbuilds remain separate, known complex form context survives until manually changed",async({page})=>{
 await page.goto("");
 const meta=await page.locator("[data-map-meta]").evaluate(n=>JSON.parse(n.textContent));
 await page.locator('[data-map-type]').selectOption('newbuilds');
 await expect(page.locator("[data-district-name]")).toHaveText(meta.complexes[0].name);
 await expect(page.locator("[data-district-links] a").first()).toHaveAttribute("href",meta.complexes[0].href);
 await expect(page.locator(".district-map__pin:visible")).toHaveCount(0);
 await expect(page.locator('.district-map__complex-pin').first()).toBeVisible();
 await page.locator("[data-district-cta]").click();
 const form=page.locator("[data-home-request-builder]");
 await expect(form.locator('[name="requestType"]')).toHaveValue("apartment");
 await expect(form.locator('[name="requestLocation"]')).toHaveValue("Шахты");
 await expect(form).toHaveAttribute("data-map-complex",meta.complexes[0].name);
 await form.locator('[name="requestType"]').selectOption("house");
 await expect(form).not.toHaveAttribute("data-map-complex",meta.complexes[0].name);
 await page.locator('[data-map-type]').selectOption('houses');
 await page.locator('[data-map-place]').selectOption('hbk');
 await page.locator("[data-district-cta]").click();
 await expect(form.locator('[name="requestType"]')).toHaveValue("house");
 await expect(form.locator('[name="requestLocation"]')).toHaveValue("ХБК");
});
test("basic catalog and all geographic links remain available without JavaScript",async({browser,baseURL})=>{
 const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:375,height:812}});
 const page=await context.newPage();await page.goto(baseURL);
 await expect(page.locator(".district-map__chips a")).toHaveCount(mapDistricts.length);
 await expect(page.locator('.district-map__chips a[data-district="kamen"]')).toHaveAttribute("href",/catalog\.html\?district=kamen$/u);
 await expect(page.locator(".district-map__areas a")).toHaveCount(3);
 await expect(page.locator(".district-map__newbuilds a").first()).toBeVisible();
 await context.close();
});
test("responsive map at all required widths, screenshots on desktop and phone",async({page},testInfo)=>{
 for(const width of [320,360,375,390,414,430,768,1024,1366,1440,1920]){
   await page.setViewportSize({width,height:width<600?844:1000});
   await page.goto("");
   const bounds=await page.locator("[data-district-map]").evaluate(root=>{
     const visible=e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
     const r=root.getBoundingClientRect();
     const labels=[...root.querySelectorAll(".district-map__pin span")].filter(visible);
     return {left:r.left,right:r.right,viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,labels:labels.length,mapWidth:root.clientWidth,mapScroll:root.scrollWidth};
   });
   expect(bounds.left,`left at ${width}`).toBeGreaterThanOrEqual(-1);
   expect(bounds.right,`right at ${width}`).toBeLessThanOrEqual(bounds.viewport+1);
   expect(bounds.scroll,`page overflow at ${width}`).toBeLessThanOrEqual(bounds.viewport+1);
   expect(bounds.mapScroll,`map overflow at ${width}`).toBeLessThanOrEqual(bounds.mapWidth+1);
   expect(bounds.labels).toBeLessThanOrEqual(1);
   await expect(page.locator('[data-map-type]')).toHaveValue('all');
   await expect(page.locator('[data-map-place]')).toBeVisible();
   await expect(page.locator('[data-map-place] option')).toHaveCount(mapDistricts.length+4);
   await expect(page.locator('.district-map__detail')).toBeHidden();
   await expect(page.locator('.district-map__complex-pin:visible')).toHaveCount(0);
   const overhead=await page.locator('[data-district-map]').evaluate(el=>el.offsetHeight-el.querySelector('.district-map__canvas').offsetHeight);
   expect(overhead).toBeLessThan(140);
   await expect(page.locator(".district-map__all")).toBeVisible();
   if(width===390||width===1440){
     await page.screenshot({path:testInfo.outputPath("map-home-"+width+".png"),animations:"disabled",fullPage:false});
     await page.locator("[data-district-map]").screenshot({path:testInfo.outputPath("map-panel-"+width+".png"),animations:"disabled"});
   }
 }
});
