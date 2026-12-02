import { test, expect } from '@playwright/test';

async function setup(page, consent = 'accepted') {
  const config = { basePath:'', analyticsTestMode:true, ga4Id:'G-TEST123456', metrikaId:12345678, analyticsPaths:['/','/index.html','/apartments.html'], analyticsListingIds:['shk-a01-studio-olymp'], web3formsAccessKey:'test-only-placeholder', endpoint:'https://api.web3forms.com/submit', redirectUrl:'/thanks.html' };
  await page.route('**/assets/js/site-config.js*', route => route.fulfill({ contentType:'text/javascript', body:`window.DOMIAN_SITE_CONFIG=${JSON.stringify(config)}` }));
  await page.route('https://www.googletagmanager.com/**', route => route.fulfill({ contentType:'text/javascript', body:'' }));
  await page.route('https://mc.yandex.ru/**', route => route.fulfill({ contentType:'text/javascript', body:'' }));
  await page.addInitScript(choice => {
    if (choice) localStorage.setItem('domian_analytics_consent', choice);
    window.gaCalls = []; window.ymCalls = [];
    window.gtag = (...args) => { window.gaCalls.push(args); if (args[1] === 'lead_form_success') sessionStorage.setItem('test_ga_success', JSON.stringify(args)); };
    window.ym = (...args) => { window.ymCalls.push(args); if (args[2] === 'lead_form_success') sessionStorage.setItem('test_ym_success', JSON.stringify(args)); };
    document.addEventListener('click', event => { if (event.target.closest('a[href^="tel:"],a[href^="mailto:"],a[target="_blank"]')) event.preventDefault(); }, true);
  }, consent);
}

test('validation, rejection and pending submit produce safe events once in both transports', async ({ page }) => {
  await setup(page);
  let release; const gate = new Promise(resolve => { release = resolve; }); let requests = 0;
  await page.route('https://api.web3forms.com/submit', async route => { requests++; await gate; await route.fulfill({status:422,contentType:'application/json',body:'{"success":false}'}); });
  await page.goto('construction.html');
  const form = page.locator('form[data-lead-form]');
  await form.locator('button[type=submit]').click();
  await expect(form.locator('[data-form-status]')).toContainText('Проверьте');
  await form.locator('[name=name]').fill('Проверка Имя');
  await form.locator('[name=phone]').fill('8 918 123-45-67');
  await form.locator('[name=privacy_consent]').check();
  await form.locator('button[type=submit]').click();
  await expect(form.locator('button[type=submit]')).toBeDisabled();
  await form.evaluate(node => node.dispatchEvent(new Event('submit', {bubbles:true,cancelable:true})));
  expect(requests).toBe(1); release();
  await expect(form.locator('[data-form-status]')).toContainText('не подтвердил');
  await expect(form.locator('[name=phone]')).toHaveValue('+79181234567');
  const calls = await page.evaluate(() => ({ga:window.gaCalls,ym:window.ymCalls}));
  const ga = calls.ga.filter(x => x[0] === 'event'); const ym = calls.ym.filter(x => x[1] === 'reachGoal');
  for (const [name,count] of [['lead_form_start',1],['lead_form_submit_attempt',1],['lead_form_error',2],['lead_form_success',0]]) {
    expect(ga.filter(x=>x[1]===name)).toHaveLength(count); expect(ym.filter(x=>x[2]===name)).toHaveLength(count);
  }
  expect(JSON.stringify(calls)).not.toMatch(/Проверка Имя|79181234567|private@example\.com|utm_source/);
});

test('success requires confirmed provider response; no events without consent', async ({ page }) => {
  await setup(page, 'declined');
  await page.route('https://api.web3forms.com/submit', route => route.fulfill({status:200,contentType:'application/json',body:'{"success":true}'}));
  await page.goto('listings/shk-a01-studio-olymp.html');
  const form = page.locator('form[data-viewing-form]');
  await form.locator('[name=phone]').fill('8 918 123-45-67');
  await form.locator('[name=privacy_consent]').check();
  await form.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/thanks\.html$/);
  expect(await page.evaluate(() => ({ga:window.gaCalls,ym:window.ymCalls}))).toEqual({ga:[],ym:[]});
});

test('confirmed provider success is sent once to both transports before redirect', async ({ page }) => {
  await setup(page);
  await page.route('https://api.web3forms.com/submit', route => route.fulfill({status:200,contentType:'application/json',body:'{"success":true}'}));
  await page.goto('listings/shk-a01-studio-olymp.html');
  const form = page.locator('form[data-viewing-form]');
  await form.locator('[name=phone]').fill('8 918 123-45-67');
  await form.locator('[name=privacy_consent]').check();
  await form.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/thanks\.html$/);
  const calls = await page.evaluate(() => [JSON.parse(sessionStorage.getItem('test_ga_success')), JSON.parse(sessionStorage.getItem('test_ym_success'))]);
  expect(calls[0]).toMatchObject(['event','lead_form_success',{form_type:'viewing'}]);
  expect(calls[1]).toMatchObject([12345678,'reachGoal','lead_form_success',{form_type:'viewing'}]);
  expect(JSON.stringify(calls)).not.toContain('79181234567');
});

test('timeout preserves input and reports uncertain delivery without success', async ({ page }) => {
  await setup(page);
  await page.route('**/assets/js/site-config.js*', route => route.fulfill({ contentType:'text/javascript', body:`window.DOMIAN_SITE_CONFIG=${JSON.stringify({basePath:'',analyticsTestMode:true,ga4Id:'G-TEST123456',metrikaId:12345678,web3formsAccessKey:'test-only-placeholder',endpoint:'https://api.web3forms.com/submit',requestTimeoutMs:200})}` }));
  await page.route('https://api.web3forms.com/submit', async route => { await new Promise(resolve => setTimeout(resolve, 800)); await route.abort().catch(() => {}); });
  await page.goto('/');
  const form=page.locator('[data-home-request-builder]');
  await form.locator('[name=requestType]').selectOption('apartment');
  await form.locator('[name=phone]').fill('8 918 123-45-67');
  await form.locator('[name=privacy_consent]').check();
  await form.locator('button[type=submit]').click();
  await expect(form.locator('[data-form-status]')).toContainText('Статус отправки неизвестен');
  await expect(form.locator('[name=phone]')).toHaveValue('+79181234567');
  const events=await page.evaluate(() => window.gaCalls.filter(x => x[0]==='event').map(x=>x[1]));
  expect(events).toContain('lead_form_error'); expect(events).not.toContain('lead_form_success');
});

test('unmarked contact links send one event while share links do not count as messages', async ({ page }) => {
  await setup(page);
  await page.goto('details.html');
  await page.locator('main a[href^="tel:"]').first().click();
  await page.locator('main a[href^="mailto:"]').first().click();
  const calls = await page.evaluate(() => ({ga:window.gaCalls,ym:window.ymCalls}));
  for (const name of ['phone_click','email_click']) {
    expect(calls.ga.filter(x=>x[0]==='event' && x[1]===name)).toHaveLength(1);
    expect(calls.ym.filter(x=>x[1]==='reachGoal' && x[2]===name)).toHaveLength(1);
  }
});

test('Metrika blocks unknown query and fragment values and stops goals when URL becomes unsafe', async ({ page }) => {
  await setup(page);
  await page.goto('/?email=private%40example.com');
  await page.evaluate(() => window.domianTrack('phone_click', {page_type:'home'}));
  expect(await page.evaluate(() => window.ymCalls)).toEqual([]);
  await page.goto('/');
  expect((await page.evaluate(() => window.ymCalls)).filter(x=>x[1]==='init')).toHaveLength(1);
  await page.evaluate(() => { history.replaceState(null, '', '/?phone=79181234567'); window.domianTrack('phone_click', {page_type:'home'}); });
  expect((await page.evaluate(() => window.ymCalls)).filter(x=>x[1]==='reachGoal')).toHaveLength(0);
  expect((await page.evaluate(() => window.gaCalls)).filter(x=>x[0]==='event' && x[1]==='phone_click')).toHaveLength(0);
  await page.goto('/#private@example.com');
  expect(await page.evaluate(() => window.ymCalls)).toEqual([]);
  await page.goto('/', {referer:'https://example.com/?email=private%40example.com'});
  expect(await page.evaluate(() => window.ymCalls)).toEqual([]);
});

test('encoded personal values in URL or referrer do not start either transport', async ({ page }) => {
  await setup(page);
  for (const [path, referer] of [
    ['/?name=%D0%98%D0%B2%D0%B0%D0%BD%D0%BE%D0%B2%20%D0%98%D0%B2%D0%B0%D0%BD', null],
    ['/?utm_source=private%2540example.com', null],
    ['/#private%40example.com', null],
    ['/private%2540example.com', null],
    ['/', 'https://www.google.com/private%40example.com'],
    ['/', 'https://www.google.com/search?phone=79181234567']
  ]) {
    await page.goto(path, referer ? {referer} : {});
    await page.evaluate(() => window.domianTrack('phone_click', {page_type:'home'}));
    expect(await page.evaluate(() => ({ga:window.gaCalls,ym:window.ymCalls}))).toEqual({ga:[],ym:[]});
  }
});

test('known attribution, category, anchor and referrer remain eligible for Metrika', async ({ page }) => {
  await setup(page);
  await page.goto('/?utm_source=yandex&utm_medium=cpc&type=houses#lead-form-section', {referer:'https://www.google.com/?utm_source=google&utm_medium=cpc'});
  await page.evaluate(() => window.domianTrack('phone_click', {page_type:'home'}));
  const calls = await page.evaluate(() => window.ymCalls);
  expect(calls.filter(x=>x[1]==='init')).toHaveLength(1);
  expect(calls.filter(x=>x[1]==='reachGoal' && x[2]==='phone_click')).toHaveLength(1);
  expect(calls.find(x=>x[1]==='hit')[2]).toContain('utm_source=yandex');
  expect(calls.find(x=>x[1]==='hit')[2]).not.toContain('type=houses');
  await page.goto('/mortgage.html#mortgage-calculator');
  await page.evaluate(() => window.domianTrack('phone_click', {page_type:'mortgage'}));
  expect((await page.evaluate(() => window.ymCalls)).filter(x=>x[1]==='reachGoal' && x[2]==='phone_click')).toHaveLength(1);
});

test('only published listing IDs are accepted as promo attribution content', async ({ page }) => {
  await setup(page);
  await page.goto('/?utm_source=agent&utm_medium=share&utm_campaign=listing_promo&utm_content=shk-a01-studio-olymp');
  expect((await page.evaluate(() => window.ymCalls)).filter(x=>x[1]==='init')).toHaveLength(1);
  expect((await page.evaluate(() => window.ymCalls)).find(x=>x[1]==='hit')[2]).toContain('utm_content=shk-a01-studio-olymp');
  await page.goto('/?utm_source=agent&utm_content=private%40example.com');
  expect(await page.evaluate(() => window.ymCalls)).toEqual([]);
});

test('known internal referrer preserves analytics on ordinary navigation', async ({ page }) => {
  await setup(page);
  await page.goto('/apartments.html');
  await page.goto('/', {referer:new URL('/apartments.html', page.url()).href});
  await page.evaluate(() => window.domianTrack('phone_click', {page_type:'home'}));
  expect((await page.evaluate(() => window.ymCalls)).filter(x=>x[1]==='reachGoal' && x[2]==='phone_click')).toHaveLength(1);
});

for (const width of [390, 1440]) for (const [path, selector] of [
  ['/', '[data-home-request-builder]'],
  ['/sell.html', '#lead-form-section form[data-lead-form]'],
  ['/listings/shk-a01-studio-olymp.html', '[data-viewing-form]'],
  ['/catalog.html?type=houses&district=hbk&priceMax=100000', '[data-catalog-alert]']
]) test(`form ${selector} remains usable at ${width}px`, async ({ page }) => {
  await page.setViewportSize({width,height:900}); await setup(page);
  let requests = 0;
  await page.route('https://api.web3forms.com/submit', route => { requests++; return route.fulfill({status:422,contentType:'application/json',body:'{"success":false}'}); });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(path);
  const form = page.locator(selector); await expect(form).toBeVisible();
  if (await form.locator('[name=name]').count()) await form.locator('[name=name]').fill('Тест');
  if (await form.locator('[name=requestType]').count()) await form.locator('[name=requestType]').selectOption('apartment');
  const type = form.locator('select[name=property_type]');
  if (await type.count() && !await type.inputValue()) await type.selectOption('apartment');
  await form.locator('[name=phone]').fill('8 918 123-45-67');
  await form.locator('[name=privacy_consent]').check();
  await form.locator('button[type=submit]').click();
  await expect(form.locator('[data-form-status]')).toContainText('не подтвердил');
  expect(requests).toBe(1); expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
