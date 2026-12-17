import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { publishedNewbuilds, reviewNewbuilds } from '../src/newbuilds.mjs';
const catalog=JSON.parse(fs.readFileSync('src/data/newbuilds.json','utf8'));
const companies=JSON.parse(fs.readFileSync('src/data/developers.json','utf8'));
const projects=publishedNewbuilds(catalog);
const projectCity = catalog.items.find(project => project.slug === 'ataman-novocherkassk').city;
const paths=['newbuilds.html','developers/',...projects.map(i=>'newbuilds/'+i.slug+'.html'),...reviewNewbuilds(catalog).map(i=>'newbuilds/'+i.slug+'.html'),...companies.items.filter(d=>d.verified).map(d=>'developers/'+d.slug+'.html')];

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
    // Load even lazy covers: an <img> tag alone does not establish a usable card.
    const covers=page.locator('[data-product-card] .product-card__media img, .catalog-detail__media img');
    expect(await page.locator('[data-product-card]').count(),path).toBe(await page.locator('[data-product-card] .product-card__media img').count());
    await covers.evaluateAll(imgs=>imgs.forEach(i=>i.loading='eager'));
    await expect.poll(()=>covers.evaluateAll(imgs=>imgs.every(i=>i.complete&&i.naturalWidth>0)),{message:path}).toBe(true);
    expect(await page.getByText('Фотографии комплекса уточняются',{exact:true}).count(),path).toBe(0);
    const links=await page.locator('[data-product-card] a').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')));
    expect(links.filter(href=>reviewNewbuilds(catalog).some(i=>href===`/newbuilds/${i.slug}.html`)),path).toEqual([]);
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

for (const width of [390, 1440]) {
  test(`city selection reaches the regional enquiry at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route(/^https:\/\//, route => route.abort());
    await page.addInitScript(() => localStorage.setItem('domian_analytics_consent', 'declined'));
    const endpoint = 'https://api.web3forms.com/submit';
    await page.route('**/assets/js/site-config.js*', route => route.fulfill({
      contentType: 'text/javascript',
      body: 'window.DOMIAN_SITE_CONFIG=' + JSON.stringify({
        analyticsTestMode: true, web3formsAccessKey: 'test-only-placeholder', endpoint
      })
    }));
    await page.route(endpoint, route => route.fulfill({ json: { success: true } }));
    await page.goto('newbuilds.html');
    const city = page.locator('[data-product-filters] select[name=city]');
    const territory = page.locator('#lead-form-section select[name=territory]');
    const projectCity = catalog.items.find(project => project.slug === 'ataman-novocherkassk').city;
    const reset = page.getByRole('button', { name: 'Сбросить' });
    for (const value of await city.locator('option').evaluateAll(options => options.map(o => o.value).filter(Boolean))) {
      await city.selectOption(value);
      await expect(territory).toHaveValue(value);
    }
    await city.selectOption(projectCity);
    await page.getByRole('link', { name: 'Подобрать квартиру в новостройке' }).press('Enter');
    await expect(page).toHaveURL(/#lead-form-section$/);
    await expect(territory).toHaveValue(projectCity);
    await city.selectOption('Батайск');
    await expect(territory).toHaveValue('Батайск');
    await reset.press('Enter');
    await expect(territory).toHaveValue('');
    await city.selectOption('Батайск');
    await city.press('Home');
    await expect(territory).toHaveValue('');
    await city.evaluate(select => select.add(new Option('Без соответствия', 'unmapped')));
    await city.selectOption('Батайск');
    await city.selectOption('unmapped');
    await expect(territory).toHaveValue('');
    await city.selectOption(projectCity);
    await page.locator('details.wishes summary').click();
    await territory.selectOption('Батайск');
    await reset.click();
    await city.selectOption(projectCity);
    await expect(territory).toHaveValue('Батайск');
    await page.locator('[data-product-card]:visible h3 a').first().click();
    await expect(territory).toHaveValue(projectCity);

    await page.goto('newbuilds.html');
    await city.selectOption(projectCity);
    await page.getByRole('link', { name: 'Подобрать квартиру в новостройке' }).click();
    const form = page.locator('#lead-form-section [data-lead-form]');
    await form.locator('details.wishes summary').click();
    await form.locator('[name=name]').fill('Тест');
    await form.locator('[name=phone]').fill('8 900 000-00-01');
    await form.locator('[name=privacy_consent]').check();
    const pending = page.waitForRequest(endpoint);
    await form.locator('[type=submit]').click();
    const request = await pending;
    const payload = await new Response(request.postDataBuffer(), {
      headers: { 'Content-Type': request.headers()['content-type'] }
    }).formData();
    expect(payload.get('territory')).toBe(projectCity);
    expect(payload.get('territory_context')).toBe(projectCity);
  });
}

const enquiryEndpoint = 'https://api.web3forms.com/submit';

async function expectTerritory(page, value) {
  await expect(page.locator('#lead-form-section [name=territory]')).toHaveValue(value);
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('domian_lead_context')).territory)).toBe(value);
}

async function submitRegionalEnquiry(page, expectedTerritory) {
  const form = page.locator('#lead-form-section [data-lead-form]');
  await form.locator('[name=name]').fill('Тест территории');
  await form.locator('[name=phone]').fill('8 900 000-00-01');
  await form.locator('[name=privacy_consent]').check();
  const pending = page.waitForRequest(enquiryEndpoint);
  await form.locator('[type=submit]').click();
  const request = await pending;
  expect(request.method()).toBe('POST');
  const payload = await new Response(request.postDataBuffer(), {
    headers: { 'Content-Type': request.headers()['content-type'] }
  }).formData();
  expect(Object.fromEntries(payload)).toMatchObject({
    territory: expectedTerritory, territory_context: expectedTerritory,
    name: 'Тест территории', phone: '+79000000001', privacy_consent: 'on',
    service: 'apartment-newbuild', goal: 'buy', property_type: 'apartment', market: 'primary',
    access_key: 'test-only-placeholder', source_cta: 'Подобрать квартиру в новостройке',
    origin_page: '/newbuilds.html', market_context: 'primary', property_type_context: 'apartment'
  });
  // The provider response is mocked as rejected so the page and context remain available.
  await expect(form.locator('[data-form-status]')).toContainText('не подтвердил');
  await expectTerritory(page, expectedTerritory);
}

for (const width of [390, 1440]) test.describe(`regional territory with saved context at ${width}px`, () => {
  let errors;
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    // Block all external traffic, including any unmocked form submission.
    await page.route(/^https:\/\//, route => route.abort());
    await page.route('**/assets/js/site-config.js*', route => route.fulfill({
      contentType: 'text/javascript',
      body: 'window.DOMIAN_SITE_CONFIG=' + JSON.stringify({
        analyticsTestMode: true, web3formsAccessKey: 'test-only-placeholder', endpoint: enquiryEndpoint
      })
    }));
    await page.route(enquiryEndpoint, route => route.fulfill({ status: 422, json: { success: false } }));
    await page.addInitScript(() => {
      localStorage.setItem('domian_analytics_consent', 'declined');
      sessionStorage.setItem('domian_lead_context', JSON.stringify({
        territory: 'Шахты', captured_at: Date.now()
      }));
    });
    await page.goto('newbuilds.html');
    await page.locator('details.wishes summary').click();
    await expectTerritory(page, '');
  });
  test.afterEach(() => expect(errors).toEqual([]));

  test('new city replaces saved territory through the help link and payload', async ({ page }) => {
    await page.locator('[data-product-filters] [name=city]').selectOption(projectCity);
    await expectTerritory(page, projectCity);
    await page.getByRole('link', { name: 'Подобрать квартиру в новостройке' }).click();
    await expect(page).toHaveURL(/#lead-form-section$/);
    await expectTerritory(page, projectCity);
    await submitRegionalEnquiry(page, projectCity);
  });

  test('manual territory survives help and comment context updates through submission', async ({ page }) => {
    await page.locator('[data-product-filters] [name=city]').selectOption(projectCity);
    await page.locator('#lead-form-section [name=territory]').selectOption('Батайск');
    await expectTerritory(page, 'Батайск');
    await page.locator('#lead-form-section [name=message]').fill('Ручной комментарий');
    await page.getByRole('link', { name: 'Подобрать квартиру в новостройке' }).click();
    await expectTerritory(page, 'Батайск');
    await expect(page.locator('#lead-form-section [name=message]')).toHaveValue('Ручной комментарий');
    await submitRegionalEnquiry(page, 'Батайск');
  });

  test('manual territory survives later city changes and filter reset', async ({ page }) => {
    const city = page.locator('[data-product-filters] [name=city]');
    await city.selectOption(projectCity);
    await page.locator('#lead-form-section [name=territory]').selectOption('Батайск');
    await city.selectOption('Ростов-на-Дону');
    await expectTerritory(page, 'Батайск');
    await page.getByRole('button', { name: 'Сбросить' }).click();
    await expect(city).toHaveValue('');
    await expectTerritory(page, 'Батайск');
    await page.getByRole('link', { name: 'Подобрать квартиру в новостройке' }).click();
    await expectTerritory(page, 'Батайск');
    await submitRegionalEnquiry(page, 'Батайск');
  });

  test('automatic changes and reset use the configured default rather than saved territory', async ({ page }) => {
    const territory = page.locator('#lead-form-section [name=territory]');
    const initialTerritory = await territory.evaluate(select =>
      select.form.dataset.defaultTerritory ?? (Array.from(select.options).find(o => o.defaultSelected) || select.options[0]).value);
    expect(initialTerritory).toBe('');
    const city = page.locator('[data-product-filters] [name=city]');
    await city.selectOption(projectCity);
    await expectTerritory(page, projectCity);
    await city.selectOption('Батайск');
    await expectTerritory(page, 'Батайск');
    await page.getByRole('button', { name: 'Сбросить' }).click();
    await expectTerritory(page, initialTerritory);
    await page.getByRole('link', { name: 'Подобрать квартиру в новостройке' }).click();
    await expectTerritory(page, initialTerritory);
    await submitRegionalEnquiry(page, initialTerritory);
  });

  test('repeated form links cannot reapply stale context over automatic or manual territory', async ({ page }) => {
    await page.locator('[data-product-filters] [name=city]').selectOption(projectCity);
    for (const value of [projectCity, 'Батайск', '']) {
      if (value !== projectCity) await page.locator('#lead-form-section [name=territory]').selectOption(value);
      for (let click = 0; click < 3; click++) {
        // Simulate another writer restoring a stale snapshot before the global handler runs.
        await page.evaluate(() => sessionStorage.setItem('domian_lead_context', JSON.stringify({
          territory: 'Шахты', captured_at: Date.now()
        })));
        await page.getByRole('link', { name: 'Подобрать квартиру в новостройке' }).press('Enter');
        await expectTerritory(page, value);
      }
    }
    await submitRegionalEnquiry(page, '');
  });

  test('regional ownership leaves restoration, criteria builders and project defaults unchanged on other pages', async ({ page }) => {
    await page.locator('#lead-form-section [name=territory]').selectOption('Батайск');
    await expectTerritory(page, 'Батайск');
    // The init script seeds the previous context again on each new document.
    await page.goto('apartments.html');
    await expect(page.locator('#lead-form-section [name=territory]')).toHaveValue('');
    expect(await page.evaluate(() => sessionStorage.getItem('domian_lead_context'))).toBeNull();
    const builder = page.locator('[data-request-builder]');
    await builder.locator('[name=requestLocation]').selectOption('Каменоломни');
    await builder.getByRole('button', { name: 'Передать критерии' }).click();
    await expectTerritory(page, 'Каменоломни');
    await expect(page.locator('#lead-form-section [name=message]')).toHaveValue(/Критерии подбора:.*Каменоломни/);
    await page.goto('newbuilds/ataman-novocherkassk.html');
    const form = page.locator('#lead-form-section [data-lead-form]');
    expect(await form.getAttribute('data-default-territory')).toBe(projectCity);
    await expect(form.locator('[name=territory]')).toHaveValue(projectCity);
    await page.locator('a[href="#lead-form-section"]').first().click();
    await expect(form.locator('[name=territory]')).toHaveValue(projectCity);
  });
});

test.describe('regional enquiry without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  for (const width of [390, 1440]) test(`help link reaches the form and direct contact at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('newbuilds.html');
    await page.getByRole('link', { name: 'Подобрать квартиру в новостройке' }).click();
    await expect(page).toHaveURL(/#lead-form-section$/);
    const section = page.locator('#lead-form-section');
    await expect(section.locator('[name=territory]')).toHaveValue('');
    await expect(section.locator('a[href^="tel:"]').first()).toBeVisible();
  });
});

test('comparison survives filtering, caps selection and clears the request', async ({page}) => {
  await page.setViewportSize({width:360,height:800});
  await page.route(/^https:/,route=>route.abort());
  await page.goto('newbuilds.html');
  const panel = page.locator('[data-complex-comparison]');
  const choices = page.locator('[data-complex]:visible');
  const field = page.locator('[name=complexes]');
  const city = await choices.first().locator('xpath=ancestor::article').getAttribute('data-city');
  await choices.first().click();
  await expect(field).toHaveCount(0);
  await page.locator('article:not([data-city="'+city+'"]) [data-complex]').first().click();
  await page.locator('[data-product-filters] [name=city]').selectOption(city);
  await expect(panel.locator('article')).toHaveCount(2);
  await expectTerritory(page,'');
  await page.locator('[data-product-filters] [type=reset]').click();
  await page.locator('[data-complex][aria-pressed=false]:visible').first().click();
  await expect(panel.locator('article')).toHaveCount(3);
  await expect(page.locator('[data-complex][aria-pressed=false]').first()).toBeDisabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const title=await panel.locator('strong').first().innerText();
  expect(await field.inputValue()).toContain(title);
  await panel.locator('article button').first().click();
  expect(await field.inputValue()).not.toContain(title+' (');
  await panel.locator('[data-clear]').click();
  await expect(field).toHaveCount(0);
  await expect(panel).toBeHidden();
  await expect(page.locator('.comparison-summary')).toBeHidden();
  await expect(page.locator('[data-lead-form] [type=submit]')).toHaveText('Запросить подборку');
});
