import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { publishedNewbuilds } from '../src/newbuilds.mjs';
const catalog=JSON.parse(fs.readFileSync('src/data/newbuilds.json','utf8'));
const companies=JSON.parse(fs.readFileSync('src/data/developers.json','utf8'));
const projects=publishedNewbuilds(catalog);
const paths=['newbuilds.html','developers/',...projects.map(i=>'newbuilds/'+i.slug+'.html'),...companies.items.filter(d=>projects.some(i=>i.developerId===d.id)).map(d=>'developers/'+d.slug+'.html')];

for(const width of [390,1440])test(`all regional pages load without JS errors, missing assets or overflow at ${width}px`,async({page},testInfo)=>{
  test.setTimeout(240000);
  await page.setViewportSize({width,height:900});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.url().includes('127.0.0.1')&&r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
  for(const path of paths){
    const response=await page.goto(path,{waitUntil:'domcontentloaded'});
    expect(response.status(),path).toBe(200);
    await expect(page.locator('h1'),path).toHaveCount(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path).toBe(true);
    expect(await page.locator('img').evaluateAll(imgs=>imgs.filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)),path).toEqual([]);
    if(['newbuilds.html','newbuilds/kultura.html','developers/sk10.html'].includes(path))await page.screenshot({path:testInfo.outputPath(path.replaceAll('/','-').replaceAll('.html','')+`-${width}.png`)});
  }
  expect(errors).toEqual([]);
});

test('regional filters combine and reset; empty results keep a contact path',async({page})=>{
  await page.goto('newbuilds.html');
  await page.locator('select[name="builder"]').selectOption('sova');
  await page.locator('select[name="city"]').selectOption('Батайск');
  await expect(page.locator('[data-product-card]:visible')).toHaveCount(2);
  await page.locator('select[name="status"]').selectOption('ready');
  await expect(page.locator('[data-product-card]:visible')).toHaveCount(1);
  await expect(page.locator('[data-product-card]:visible h3')).toHaveText('Пульс');
  await page.locator('input[name="query"]').fill('несуществующий адрес 987');
  await expect(page.locator('[data-product-empty]')).toBeVisible();
  await page.locator('button[type="reset"]').click();
  await expect(page.locator('[data-product-empty]')).toBeHidden();
  await expect(page.locator('a[href="#lead-form-section"]').first()).toBeVisible();
});
