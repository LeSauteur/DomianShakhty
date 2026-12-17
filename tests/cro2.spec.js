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
    ['/sell.html', { goal: 'valuation' }],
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
