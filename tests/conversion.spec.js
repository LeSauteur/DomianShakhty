import { test, expect } from '@playwright/test';

async function setup(page, consent = 'accepted', nativeQueue = false) {
  const config = { basePath:'', analyticsTestMode:true, ga4Id:'G-TEST123456', metrikaId:12345678, analyticsPaths:['/','/index.html','/apartments.html'], analyticsListingIds:['shk-a01-studio-olymp'], web3formsAccessKey:'test-only-placeholder', endpoint:'https://api.web3forms.com/submit', redirectUrl:'/thanks.html' };
  await page.route('**/assets/js/site-config.js*', route => route.fulfill({ contentType:'text/javascript', body:`window.DOMIAN_SITE_CONFIG=${JSON.stringify(config)}` }));
  await page.route('https://www.googletagmanager.com/**', route => route.fulfill({ contentType:'text/javascript', body:'' }));
  await page.route('https://mc.yandex.ru/**', route => route.fulfill({ contentType:'text/javascript', body:'' }));
  await page.addInitScript(({choice,nativeQueue}) => {
    if (choice) localStorage.setItem('domian_analytics_consent', choice);
    window.gaCalls = []; window.ymCalls = [];
    if (!nativeQueue) window.gtag = (...args) => { window.gaCalls.push(args); if (args[1] === 'lead_form_success') sessionStorage.setItem('test_ga_success', JSON.stringify(args)); };
    window.ym = (...args) => { window.ymCalls.push(args); if (args[2] === 'lead_form_success') sessionStorage.setItem('test_ym_success', JSON.stringify(args)); };
    document.addEventListener('click', event => { if (event.target.closest('a[href^="tel:"],a[href^="mailto:"],a[target="_blank"]')) event.preventDefault(); }, true);
  }, {choice:consent,nativeQueue});
}

for (const mode of ['JavaScript off', 'form handler blocked']) test.describe(mode, () => {
  test.use({ javaScriptEnabled: mode !== 'JavaScript off' });

  test('lead fields cannot be sent by clicking or pressing Enter', async ({ page, baseURL }) => {
    test.setTimeout(60_000);
    const unsafeRequests = [];
    const origin = new URL(baseURL).origin;
    await page.route('**/*', route => {
      const request = route.request();
      if (new URL(request.url()).origin !== origin || request.method() !== 'GET' ||
          request.postData() || /79000000000|LeadFixtureOnly/u.test(request.url())) {
        unsafeRequests.push({ url: request.url(), method: request.method(), body: request.postData() });
        return route.abort();
      }
      if (mode === 'form handler blocked' && new URL(request.url()).pathname.endsWith('/form-handler.js')) return route.abort();
      return route.continue();
    });

    for (const [path, selector, contact] of [
      ['/', '[data-home-request-builder]', '[data-lead-fallback] a[href^="tel:"]'],
      ['/newbuilds.html', '#lead-form-section form', '[data-lead-fallback] a[href^="tel:"]'],
      ['/catalog.html?type=houses&district=hbk&priceMax=100000', '[data-catalog-alert]', '[data-lead-fallback] a[href^="tel:"]'],
      ['/listings/shk-a01-studio-olymp.html', '[data-viewing-form]', '[data-lead-fallback] a[href="/contacts.html"]'],
      ['/previews/evening-home.html', '.contact-form', '#contact-form .contact__phone[href^="tel:"]'],
    ]) {
      await page.goto(path);
      const form = page.locator(selector);
      const phone = form.locator('[name=phone]');
      const button = form.locator('button[type=submit]');
      const contactLink = selector === '.contact-form' ? page.locator(contact) : form.locator(contact);
      await expect(contactLink).toBeVisible();
      await expect(form.locator('[data-lead-fallback]')).toBeVisible();
      if (selector === '[data-viewing-form]') {
        await expect(form.locator('[data-lead-fallback]')).toContainText('Ш-К01');
        await expect(page.locator('[data-phone-control] a[href^="tel:"]').first()).toBeHidden();
      }
      await expect(phone).toBeDisabled();
      await expect(button).toBeDisabled();
      const before = await page.evaluate(() => ({ url: location.href, historyLength: history.length, state: history.state }));
      const payload = await form.evaluate(node => {
        node.elements.phone.value = '+79000000000';
        node.elements.privacy_consent.checked = true;
        if (node.elements.name) node.elements.name.value = 'LeadFixtureOnly';
        if (node.elements.message) node.elements.message.value = 'LeadFixtureOnly';
        return [...new FormData(node)];
      });
      expect(payload, path).toEqual([]);
      await button.click({ force: true });
      await phone.press('Enter');
      expect(await page.evaluate(() => ({ url: location.href, historyLength: history.length, state: history.state })), path).toEqual(before);
      expect(unsafeRequests, path).toEqual([]);
    }
  });
});

test('invalid configuration keeps the form disabled and the office contact available', async ({ page }) => {
  const providerCalls = [];
  await page.route('https://api.web3forms.com/**', route => { providerCalls.push(route.request().method()); return route.abort(); });
  let runtime;
  await page.route('**/assets/js/site-config.js*', route => route.fulfill({
    contentType: 'text/javascript', body: `window.DOMIAN_SITE_CONFIG=${JSON.stringify(runtime)}`,
  }));
  for (const [web3formsAccessKey, endpoint] of [
    ['', 'https://api.web3forms.com/submit'],
    ['test-only-placeholder', '/catalog.html'],
  ]) {
    runtime = { web3formsAccessKey, endpoint };
    await page.goto('/');
    const form = page.locator('[data-home-request-builder]');
    await expect(form.locator('[name=phone]')).toBeDisabled();
    await expect(form.locator('[data-lead-fallback] a[href^="tel:"]')).toBeVisible();
    expect(await form.evaluate(node => node.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))).toBe(false);
    expect(providerCalls).toEqual([]);
  }
});

test('missing criteria or calendar script keeps the dependent form closed', async ({ page }) => {
  let blockedScript;
  await page.route('**/assets/js/**', route => {
    const script = new URL(route.request().url()).pathname.split('/').pop();
    return script === blockedScript ? route.abort() : route.continue();
  });
  const providerCalls = [];
  await page.route('https://api.web3forms.com/**', route => { providerCalls.push(route.request().method()); return route.abort(); });
  for (const [path, script, selector] of [
    ['/', 'site.js', '[data-home-request-builder]'],
    ['/listings/shk-a01-studio-olymp.html', 'listing-pump.js', '[data-viewing-form]'],
  ]) {
    blockedScript = script;
    await page.goto(path);
    const form = page.locator(selector);
    await expect(form.locator('[name=phone]')).toBeDisabled();
    await expect(form.locator('[data-lead-fallback] a')).toBeVisible();
    expect(await form.evaluate(node => node.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))).toBe(false);
    expect(providerCalls).toEqual([]);
  }
});

test('phone normalization preserves international country codes and rejects malformed numbers', async ({ page }) => {
  await setup(page, 'declined');
  let requests = 0;
  await page.route('https://api.web3forms.com/submit', route => {
    requests++;
    return route.fulfill({ status: 200, json: { success: requests === 2 } });
  });
  await page.goto('/newbuilds.html');
  const cases = [
    ['+7900000000', ''], ['+79000000000', '+79000000000'], ['+44 1234-5678', '+4412345678'],
    ['8 (900) 000-00-00', '+79000000000'], ['9000000000', '+79000000000'], ['79000000000', '+79000000000'],
    ['9OO0000000', ''], ['++79000000000', ''], ['900+0000000', ''],
    ['+123456789012345', '+123456789012345'], ['+1234567890123456', ''],
  ];
  expect(await page.evaluate(values => values.map(value => window.domianLeadForm.normalizePhone(value)), cases.map(([value]) => value)))
    .toEqual(cases.map(([, expected]) => expected));
  const form = page.locator('#lead-form-section form');
  const phone = form.locator('[name=phone]');
  const consent = form.locator('[name=privacy_consent]');
  const submit = form.locator('button[type=submit]');
  const status = form.locator('[data-form-status]');
  await expect(form.locator('[data-lead-fallback]')).toBeHidden();
  await expect(consent).not.toBeChecked();
  await form.locator('.wishes summary').click();
  await form.locator('[name=name]').fill('Проверка');
  await phone.fill('+7900000000');
  await submit.click();
  await expect(phone).toHaveAttribute('aria-invalid', 'true');
  await expect(consent).toHaveAttribute('aria-invalid', 'true');
  await phone.fill('+44 1234-5678');
  await submit.click();
  await expect(consent).toHaveAttribute('aria-invalid', 'true');
  expect(requests).toBe(0);
  await consent.check();
  await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { value: false, configurable: true }));
  await submit.click();
  await expect(status).toContainText('Нет подключения к интернету');
  await expect(phone).toHaveValue('+4412345678');
  await expect(consent).toBeChecked();
  expect(requests).toBe(0);
  await page.evaluate(() => { delete navigator.onLine; });
  await submit.click();
  await expect(status).toContainText('не подтвердил');
  await expect(phone).toHaveValue('+4412345678');
  expect(requests).toBe(1);
  const reference = (await status.innerText()).match(/SH-[A-F0-9]{12}/)[0];
  const retry = page.waitForRequest('https://api.web3forms.com/submit');
  await submit.click();
  expect((await retry).postDataBuffer().toString()).toContain(reference);
  await expect(page).toHaveURL(/thanks\.html$/u);
  await expect(page.locator('[data-thanks-message]')).toHaveText('Сервис принял заявку. Если вопрос срочный, позвоните в офис');
  await expect(page.getByRole('link', { name: 'Контакты офиса' })).toBeVisible();
  expect(requests).toBe(2);
  await expect(page.getByText('Код обращения ' + reference)).toBeVisible();
});

test('validation, rejection and pending submit produce safe events once in both transports', async ({ page }) => {
  await setup(page);
  let release; const gate = new Promise(resolve => { release = resolve; }); let requests = 0;
  await page.route('https://api.web3forms.com/submit', async route => { requests++; await gate; await route.fulfill({status:422,contentType:'application/json',body:'{"success":true}'}); });
  await page.goto('construction.html');
  const form = page.locator('form[data-lead-form]');
  await form.locator('button[type=submit]').click();
  await expect(form.locator('[data-form-status]')).toContainText('Проверьте');
  await form.locator('.wishes summary').click();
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
  expect(JSON.stringify(calls)).not.toMatch(/SH-[A-F0-9]{12}/);
  await expect(page.getByText(/Код обращения SH-[A-F0-9]{12}/)).toBeVisible();
});

test('timeout preserves input and reports uncertain delivery without success', async ({ page }) => {
  await setup(page);
  await page.route('**/assets/js/site-config.js*', route => route.fulfill({ contentType:'text/javascript', body:`window.DOMIAN_SITE_CONFIG=${JSON.stringify({basePath:'',analyticsTestMode:true,ga4Id:'G-TEST123456',metrikaId:12345678,web3formsAccessKey:'test-only-placeholder',endpoint:'https://api.web3forms.com/submit',requestTimeoutMs:200})}` }));
  await page.route('https://api.web3forms.com/submit', async route => { await new Promise(resolve => setTimeout(resolve, 800)); await route.abort().catch(() => {}); });
  await page.goto('/');
  const form=page.locator('[data-home-request-builder]');
  await form.locator('.wishes summary').click();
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

test('the privacy notice offers a separate choice before either counter loads', async ({ page }) => {
  const runtime = { basePath: '', analyticsTestMode: true, ga4Id: 'G-TEST123456', metrikaId: 12345678, analyticsPaths: ['/privacy.html'] };
  await page.route('**/assets/js/site-config.js*', route => route.fulfill({ contentType: 'text/javascript', body: `window.DOMIAN_SITE_CONFIG=${JSON.stringify(runtime)}` }));
  await page.route('https://www.googletagmanager.com/**', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.route('https://mc.yandex.ru/**', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto('/privacy.html');
  const scripts = page.locator('script[src*="mc.yandex.ru"], script[src*="googletagmanager.com"]');
  await expect(page.locator('.analytics-consent a[href="/privacy.html"]')).toBeVisible();
  await expect(page.locator('.analytics-consent a[href="/cookies.html"]')).toBeVisible();
  await expect(scripts).toHaveCount(0);
  await page.locator('[data-analytics-decline]').click();
  await page.reload();
  await expect(page.locator('.analytics-consent')).toHaveCount(0);
  await expect(scripts).toHaveCount(0);

  await page.evaluate(() => localStorage.removeItem('domian_analytics_consent'));
  await page.reload();
  const ga4 = page.waitForRequest('https://www.googletagmanager.com/**');
  const metrika = page.waitForRequest('https://mc.yandex.ru/**');
  await page.locator('[data-analytics-accept]').click();
  await Promise.all([ga4, metrika]);
  await expect(scripts).toHaveCount(2);
});

for (const width of [390, 1440]) {
  for (const scenario of [
    { name: 'clean page', suffix: '', allowed: {} },
    {
      name: 'private URL and referrer',
      suffix: '?phone=79005550173&email=url-private%40example.com&name=PrivateName#private-fragment',
      referrerPath: '/private-referrer-path?phone=79005550174&email=ref-private%40example.com#private-referrer-fragment',
      allowed: {}
    },
    {
      name: 'approved and unknown campaign parameters',
      suffix: '?utm_source=agent&utm_medium=share&utm_campaign=listing_promo&utm_content=shk-a01-studio-olymp&utm_custom=unknown&gclid=google-click&yclid=yandex-click',
      allowed: { utm_source: 'agent', utm_medium: 'share', utm_campaign: 'listing_promo', utm_content: 'shk-a01-studio-olymp' }
    },
    {
      name: 'rejected campaign values and stale session data',
      suffix: '?utm_source=source-private%40example.com&utm_content=unpublished-id&utm_term=term-private%40example.com',
      stored: { utm_source: 'google', utm_medium: '79005550175', utm_campaign: 'unknown-campaign', gclid: 'old-click' },
      referrerOverride: 'https://private-user:private-password@www.google.com/search',
      allowed: {}
    }
  ]) {
    test(`Web3Forms receives filtered payload for ${scenario.name} at ${width}px`, async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height: 900 });
      await setup(page, 'declined');
      if (scenario.stored) {
        await page.addInitScript(({ stored, referrerOverride }) => {
          for (const [key, value] of Object.entries(stored)) sessionStorage.setItem('domian_' + key, value);
          Object.defineProperty(document, 'referrer', { value: referrerOverride });
        }, { stored: scenario.stored, referrerOverride: scenario.referrerOverride });
      }
      await page.route('https://api.web3forms.com/submit', route => route.fulfill({ status: 200, json: { success: true } }));
      const referrer = scenario.referrerPath ? new URL(scenario.referrerPath, baseURL) : null;
      const pageUrl = new URL('/construction.html', baseURL);
      await page.goto(pageUrl.href + scenario.suffix, referrer ? { referer: referrer.href } : {});
      if (referrer) expect(await page.evaluate(() => document.referrer)).toContain(referrer.pathname + referrer.search);
      const form = page.locator('form[data-lead-form]');
      await form.locator('.wishes summary').click();
      await form.locator('[name=name]').fill('Тестовое имя');
      await form.locator('[name=phone]').fill('8 918 123-45-67');
      await form.locator('[name=message]').fill('Тестовый комментарий');
      await form.locator('[name=privacy_consent]').check();
      const requestPromise = page.waitForRequest('https://api.web3forms.com/submit');
      await form.locator('button[type=submit]').click();
      const request = await requestPromise;
      expect(request.method()).toBe('POST');
      const headers = await request.allHeaders();
      expect(headers.referer).toBeUndefined();
      const body = await new Response(request.postDataBuffer(), { headers: { 'Content-Type': headers['content-type'] } }).formData();
      expect(Object.fromEntries(body)).toMatchObject({
        access_key: 'test-only-placeholder',
        page_url: pageUrl.href,
        name: 'Тестовое имя',
        phone: '+79181234567',
        message: 'Тестовый комментарий',
        privacy_consent: 'on',
        service: 'house-builder',
        goal: 'buy',
        property_type: 'house',
        market: 'primary',
        origin_page: '/construction.html'
      });
      expect(body.get('referrer')).toBe(referrer?.origin ?? null);
      const attribution = [...body].filter(([key]) => /^(?:utm_|gclid$|yclid$)/u.test(key));
      expect(attribution).toHaveLength(Object.keys(scenario.allowed).length);
      expect(Object.fromEntries(attribution)).toEqual(scenario.allowed);
      expect(request.postData()).not.toMatch(/private|7900555017[345]|PrivateName|unpublished-id|unknown-campaign/u);
      await expect(page).toHaveURL(/thanks\.html$/u);
      await expect(page.locator('[data-thanks-title]')).toHaveText('Спасибо за обращение');
    });
  }
}

for (const width of [390, 1440]) for (const [path, selector] of [
  ['/', '[data-home-request-builder]'],
  ['/sell.html', '#lead-form-section form[data-lead-form]'],
  ['/listings/shk-a01-studio-olymp.html', '[data-viewing-form]'],
  ['/catalog.html?type=houses&district=hbk&priceMax=100000', '[data-catalog-alert]']
]) test(`form ${selector} remains usable at ${width}px`, async ({ page }) => {
  await page.setViewportSize({width,height:900}); await setup(page);
  let requests = 0;
  await page.route('https://api.web3forms.com/submit', route => {
    const success = ++requests === 2;
    return route.fulfill({ status: success ? 200 : 422, json: { success } });
  });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(path);
  const form = page.locator(selector); await expect(form).toBeVisible();
  await form.locator('.wishes summary').click();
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
  await form.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/thanks\.html$/u);
  expect(requests).toBe(2);
});

test('only public referral routes and categorical form attributes reach counters', async ({page}) => {
  await setup(page, "accepted", true);
  for (const host of ['ya.ru','yandex.ru/maps/','yandex.ru/maps/org/6252687869/','yandex.ru/maps/org/domian/6252687869/','2gis.ru/shakhty/firm/70000001105836319','2gis.ru','chatgpt.com','www.perplexity.ai','t.me','max.ru']) {
    await page.goto('/apartments.html?rooms=1&priceMax=4000000&priceMin=900000&utm_source=2gis&utm_campaign=office_profile', {referer:'https://'+host});
    expect(await page.evaluate(()=>window.ymCalls.filter(x=>x[1]==='hit').length)).toBe(1);
    expect(await page.evaluate(()=>window.dataLayer.filter(x=>x[1]==='page_view').length)).toBe(1);
  }
  await page.evaluate(()=>window.domianTrack('lead_form_start',{source_cta:'privateName',lead_goal:'privateName'}));
  expect(await page.evaluate(()=>JSON.stringify([window.ymCalls,window.dataLayer]))).not.toContain('privateName');
  for(const path of ['ya.ru/search?text=private','2gis.ru/private','2gis.ru/shakhty/firm/123/private','yandex.ru/maps/org/123/?text=private','chatgpt.com/c/private','ya.ru.example.org']){
    await page.goto('/', {referer:'https://'+path});
    expect(await page.evaluate(()=>[window.ymCalls,window.dataLayer || []])).toEqual([[],[]]);
  }
});
