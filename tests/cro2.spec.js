import { test, expect } from '@playwright/test';


const home = '/';
const kamen = '/guides/dom-v-kamenolomnyah-dvor-i-planirovka.html';
const move = '/guides/iz-persianovki-kuda-pereehat.html';
const listing = '/listings/shk-a01-studio-olymp.html';
const endpoint = 'https://api.web3forms.com/submit';
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort());
});

test('one short request per page, validation and page-local intent', async ({ page }) => {
  test.setTimeout(150000);
  const sent = [];
  await page.route(endpoint, async route => {
    const req = route.request();
    const data = await new Response(req.postDataBuffer(), { headers: { 'Content-Type': req.headers()['content-type'] } }).formData();
    sent.push(Object.fromEntries(data));
    await route.fulfill({ status: 200, json: { success: false } });
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const form = page.locator('form[data-lead-form]');
  for (const [url, expected, action] of [
    [home, { property_type: '', territory: '', goal: 'buy' }],
    [kamen, { property_type: 'house', territory: 'Каменоломни' }],
    [move, { property_type: '', territory: '', market: '' }],
    [listing, { listing_request: 'viewing', listing_id: 'shk-a01-studio-olymp' }],
    [listing, { listing_request: 'similar', source_cta: 'listing_similar' }, '[data-similar-request]'],
    ['/valuation.html', { goal: 'valuation' }],
    ['/sell.html', { goal: 'sell', lead_goal: 'sell', lead_type: 'sell' }],
    ['/sell.html', { goal: 'sell', lead_goal: 'sell', lead_type: 'sell' }, 'a.button.button--primary[data-seller-action]'],
    ['/sell.html', { goal: 'sell', source_cta: 'Обсудить продажу' }, '[data-seller-action]'],
    ['/catalog.html?type=houses&city=kamenolomni', { territory: 'Каменоломни', property_type: 'house' }],
    ['/newbuilds/ataman-novocherkassk.html', { property_type: 'apartment', market: 'primary' }],
    ['/newbuilds.html', { property_type: 'apartment', market: 'primary', territory: '' }, 'compare']
  ]) {
    await page.goto(url, {waitUntil:'domcontentloaded'});
    await expect(form).toHaveCount(1);
    if (action === 'compare') {
      const first = page.locator('[data-complex]').first();
      const city = await first.locator('xpath=ancestor::article').getAttribute('data-city');
      await first.click();
      await page.locator('article:not([data-city="'+city+'"]) [data-complex]').first().click();
      await page.locator('[data-complex-comparison] a').click();
    } else if (action) await page.locator(action).first().click();
    const count = sent.length;
    const phone = form.locator('[name=phone]');
    const consent = form.locator('[name=privacy_consent]');
    const button = form.locator('button[type=submit]');
    await expect(consent).not.toBeChecked();
    await phone.fill('000');
    await consent.check();
    await button.click();
    await expect(phone).toHaveAttribute('aria-invalid','true');
    await consent.uncheck();
    await phone.fill('89991234567');
    await button.click();
    await expect(consent).toHaveAttribute('aria-invalid','true');
    expect(sent.length).toBe(count);
    await consent.check();
    await button.click();
    await expect(form.locator('[data-form-status]')).toContainText('не подтвердил');
    expect(sent.length).toBe(count+1);
    const data = sent.at(-1);
    for (const [key,value] of Object.entries(expected)) expect(data[key],url+' '+key).toBe(value);
    expect(data.page_url).toBe(new URL(url.split('?')[0],page.url()).href);
    expect(data.source_cta).toBeTruthy();
    expect(data.viewing_date).toBeUndefined();
    expect(data.viewing_time).toBeUndefined();
    if (url === kamen || url === move) expect(data.guide_topic).toBe(await page.locator('h1').innerText());
    if (action === 'compare') expect(data.complexes.match(/\([a-z0-9-]+\)/g)).toHaveLength(2);
    expect(await page.evaluate(()=>JSON.stringify([location.href,localStorage,sessionStorage]))).not.toContain('9991234567');
  }
  expect(errors).toEqual([]);
});

for (const width of [360,390]) test('mobile consent, focus and contacts '+width, async ({page}) => {
  test.setTimeout(80000);
  await page.setViewportSize({width,height:844});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', item => { if (item.type()==='error') errors.push(item.text()); });
  const calls = [];
  await page.route(/^https:\/\//, route => {
    calls.push(new URL(route.request().url()).host);
    return route.fulfill({ contentType:'text/javascript',body:'' });
  });
  await page.route('**/assets/js/site-config.js*',route=>route.fulfill({
    contentType:'text/javascript',body:'window.DOMIAN_SITE_CONFIG='+JSON.stringify({
      analyticsTestMode:true,basePath:'',ga4Id:'G-TEST123456',analyticsPaths:['/'],
      web3formsAccessKey:'test-only-placeholder',endpoint
    })
  }));
  const bar = page.locator('.mobile-contacts');
  for (const choice of ['decline','accept']) {
    await page.goto('/');
    const banner = page.locator('.analytics-consent');
    await expect(banner).toBeVisible();
    expect((await banner.boundingBox()).y).toBeGreaterThanOrEqual((await page.locator('.site-header').boundingBox()).height);
    expect(calls).toEqual([]);
    if (choice==='decline' && width===390) await page.screenshot({path:'artifacts/home.png'});
    await page.evaluate(()=>scrollTo(0,1600));
    await expect(bar).toBeHidden();
    await banner.locator('[data-analytics-'+choice+']').click();
    await expect(banner).toHaveCount(0);
    await page.evaluate(()=>scrollTo(0,1600));
    await expect(bar).toBeVisible();
    if (choice==='decline') expect(calls).toEqual([]);
    const summary = bar.locator('summary');
    await summary.focus();
    await summary.press('Enter');
    await expect(bar.locator('.bar-channels a')).toHaveCount(2);
    await summary.press('Escape');
    await expect(summary).toBeFocused();
    await expect(bar.locator('details')).not.toHaveAttribute('open','');
    await page.locator('[data-menu-toggle]').click();
    await expect(bar).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(bar).toBeVisible();
    await bar.locator('.bar-action').click();
    const form = page.locator('[data-home-request-builder]');
    await expect(form).toBeInViewport();
    await expect(bar).toBeHidden();
    await form.locator('[name=phone]').focus();
    await page.setViewportSize({width,height:460});
    await expect(bar).toBeHidden();
    await page.setViewportSize({width,height:844});
    await form.locator('summary').click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
    expect(await form.locator('select,input[type=tel]').evaluateAll(nodes=>nodes.every(n=>parseFloat(getComputedStyle(n).fontSize)>=16))).toBe(true);
    expect(await page.locator('.mobile-contacts > a, .mobile-contacts summary,.home-request .consent,.home-request [type=submit]').evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().height>=44 || !n.getClientRects().length))).toBe(true);
    await page.evaluate(()=>{localStorage.removeItem('domian_analytics_consent');document.activeElement.blur();scrollTo(0,1600);});
    await expect(bar).toBeVisible();
    expect(await bar.locator('summary, .bar-action, a[href^="tel:"]').evaluateAll(nodes=>nodes.every(n=>n.offsetHeight>=44 && n.offsetWidth>=44))).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('guide district links select one-room apartments and preserve the district', async ({page})=>{
  await page.goto('/guides/odnokomnatnaya-kvartira-centr-hbk-shakhty.html');
  const links=await page.locator('.offer-more').evaluateAll(nodes=>nodes.map(n=>n.href));
  expect(links.length).toBeGreaterThan(0);
  for (const href of links) {
    await page.goto(href);
    const params=new URL(href).searchParams;
    expect(params.get('rooms')).toBe('1');
    const cards=page.locator('[data-product-card]:visible');
    expect(await cards.count()).toBeGreaterThan(0);
    for(const card of await cards.all()){
      await expect(card).toHaveAttribute('data-city','shakhty');
      await expect(card).toHaveAttribute('data-rooms','1');
      await expect(card).toHaveAttribute('data-district-key',params.get('district'));
      await expect(card).toHaveAttribute('data-type','apartments');
    }
  }
});

test('office trust and expert profiles are visible and linked on mobile',async({page})=>{
  await page.setViewportSize({width:360,height:800});
  await page.goto('/');
  await expect(page.getByText(/В топ-10 офисов по продажам · 60\+ сделок в месяц/)).toHaveCount(1);
  await expect(page.locator('.home-office a[href*="yandex.ru/maps"]').first()).toBeVisible();
  for(const [url,selector,slug] of [
    ['/','.home-office','maria-voronina'],
    [kamen,'.expert-link','olga-chernenko'],
    ['/construction.html','.expert-link','roman-roslyakov']
  ]) {
    if(url!=='/') await page.goto(url);
    const block=page.locator(selector).first();
    if(url!=='/') await expect(block).toHaveAttribute('href','/team/'+slug+'.html');
    const img=block.locator('img').first();
    await img.scrollIntoViewIfNeeded();
    await expect.poll(()=>img.evaluate(el=>el.naturalWidth)).toBeGreaterThan(0);
    if(url==='/') expect(await img.evaluate(el=>el.currentSrc)).toContain(slug);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});

test('seller entry preserves category and accepts an explicit change before submission', async ({page}) => {
  const submitted = [];
  await page.route(endpoint, async route => {
    const req = route.request();
    const data = await new Response(req.postDataBuffer(),{headers:{'Content-Type':req.headers()['content-type']}}).formData();
    submitted.push([data.get('lead_goal'),data.get('property_type_context'),data.get('lead_type')]);
    await route.fulfill({json:{success:false}});
  });
  for (const [path,owner] of [['secondary-houses','house'],['secondary-apartments','apartment']]) {
    await page.goto('/'+path+'.html');
    await page.locator('.decision-links a[href*="owner="]').click();
    const form = page.locator('form[data-lead-form]');
    await expect(form.locator('[name=goal]')).toHaveValue('sell');
    await expect(form.locator('[name=property_type]')).toHaveValue(owner);
    await form.locator('.wishes summary').click();
    const changed = owner === 'house' ? 'apartment' : 'house';
    await form.locator('[name=property_type]').selectOption(changed);
    await form.locator('[name=phone]').fill('89990000000');
    await form.locator('[name=privacy_consent]').check();
    await form.locator('[type=submit]').click();
    await expect(form.locator('[data-form-status]')).toContainText('не подтвердил');
    expect(submitted.at(-1)).toEqual(['sell',changed,'sell']);
    await expect(form.locator('.wishes summary')).toContainText(changed === 'house' ? /дом/i : /квартир/i);
  }
});
