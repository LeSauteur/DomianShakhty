import { test, expect } from '@playwright/test';
import { inventory } from '../src/move.mjs';
import fs from 'node:fs';

const all = inventory(JSON.parse(fs.readFileSync('src/data/listings.json', 'utf8')));
const house = all.find(o => o.type === 'house-secondary' && o.price > 500000);
const digits = n => String(n).split('').join('\\s*');
test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
});
test('move: only published secondary housing within the city', () => {
  const other = { ...house, id:'other' };
  expect(inventory([house,house,{...other, location:'ayutinskiy'}, {...other, verified:false},
    {...other, type:'land'}, {...other, type:'house-new'}, {...other, price:0}, {...other, status:'sold'}])).toEqual([house]);
  expect(inventory([])).toEqual([]);
});
test('move: sale, debt, target, type switch, overflow and privacy', async ({page}) => {
  await page.setViewportSize({width:360,height:800});
  await page.goto('sell.html#move');
  const sale = page.locator('#move-sale');
  const result = page.locator('[data-total]');
  await expect(result).toContainText('Укажите');
  await sale.fill('1 000 000');
  await page.locator('#move-debt').fill('1200000');
  await expect(result).toContainText('не хватает');
  await expect(page.locator('[data-request]')).toBeHidden();
  await sale.fill('1000000000000000');
  await expect(result).toContainText('12 цифр');
  await sale.fill('2 345 678');
  await page.locator('#move-debt').fill('345678');
  await page.locator('#move-type').selectOption('apartment');
  await expect(result).toContainText(/2\s*000\s*000/);
  const links = await page.locator('[data-choices] a').evaluateAll(nodes=>nodes.map(n=>n.pathname));
  expect(links.every(url=>all.some(i=>i.type==='apartment-secondary' && url.endsWith('/'+i.id+'.html')))).toBe(true);
  await expect(page.locator('#move-target')).toHaveValue('');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360);
  expect(await page.evaluate(()=>location.href + JSON.stringify(sessionStorage) + JSON.stringify(localStorage))).not.toContain('345678');
});
test('move: card to calculation to one editable seller request, failed delivery stays editable',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const sent=[];
  await page.route('https://api.web3forms.com/submit',route=>{
    sent.push(route.request().postData());
    return route.fulfill({status:422,json:{success:false}});
  });
  await page.goto('listings/'+house.id+'.html');
  await page.locator('[data-move-id]').click();
  await expect(page.locator('#move-target')).toHaveValue(house.id);
  await page.locator('#move-sale').fill(String(house.price));
  const options = page.locator('[data-picked] > div');
  await expect(options).toContainText('Без доплаты');
  await page.locator('#move-debt').fill('123456');
  await expect(options).toContainText(new RegExp('Доплата '+digits(123456)));
  await page.locator('#move-extra').fill('200000');
  await expect(options).toContainText(new RegExp('Остаток '+digits(76544)));
  const form=page.locator('form[data-lead-form]');
  const msg=form.locator('textarea');
  await form.locator('.wishes summary').click();
  await msg.fill('Звонить вечером.');
  await page.locator('[data-request]').click();
  await page.locator('[data-request]').click();
  const comment=await msg.inputValue();
  expect(comment).toContain('Звонить вечером.');
  expect(comment.split(house.id)).toHaveLength(2);
  await form.locator('[name=name]').fill('Тест');
  await form.locator('[name=phone]').fill('89995554433');
  await form.locator('[name=property_type]').selectOption('apartment');
  await form.locator('[name=privacy_consent]').check();
  await form.locator('[type=submit]').click();
  await expect.poll(()=>sent.length).toBe(1);
  expect(sent[0].includes('123456')).toBe(false);
  expect(sent[0].includes(house.id)).toBe(true);
  await expect(msg).toHaveValue(comment);
  await page.locator('.hero-actions a[href="#lead-form-section"]').first().click();
  await expect(msg).toHaveValue('Звонить вечером.');
  await expect(form.locator('[name=goal]')).toHaveValue('sell');
  await expect(form.locator('[name=service]')).toHaveValue('sell');
  await expect(form.locator('[type=submit]')).toHaveText('Обсудить продажу');
  await expect(page.locator('#move-debt')).toHaveValue('123456');
  await expect(form.locator('[type=submit]')).toBeEnabled();
});
test('move: stale target, zero matching offers and static fallback',async({page})=>{
  await page.addInitScript(()=>sessionStorage.setItem('domian.move.target','unknown'));
  await page.goto('sell.html#move');
  await expect(page.locator('#move-target')).toHaveValue('');
  await page.locator('#move-sale').fill('1');
  await expect(page.locator('[data-choices]')).toContainText('пока нет');
  await expect(page.locator('[data-choices] a')).toHaveCount(1);
  expect(fs.readFileSync('dist/sell.html','utf8')).toContain('Из цены нового жилья вычтите');
});

test('seller situation is opt-in and survives rejected submission', async ({page}) => {
  const values = [];
  await page.route('https://api.web3forms.com/submit',async route=>{
    const req = route.request();
    const data = await new Response(req.postDataBuffer(),{headers:{'Content-Type':req.headers()['content-type']}}).formData();
    values.push([data.get('goal'),data.get('seller_situation')]);
    await route.fulfill({json:{success:false}});
  });
  await page.goto('/sell.html');
  const form = page.locator('form[data-lead-form]');
  const check = page.locator('.seller-case input').nth(1);
  await check.check();
  await page.getByRole('link', {name:'Обсудить мою ситуацию', exact:true}).click();
  await form.locator('[name=phone]').fill('89991234567');
  await form.locator('[name=privacy_consent]').check();
  await form.locator('[type=submit]').click();
  await expect(form.locator('[data-form-status]')).toContainText('не подтвердил');
  await expect(check).toBeChecked();
  await check.uncheck();
  if (!(await form.locator('[name=goal]').isVisible())) await form.locator('.wishes summary').click();
  await form.locator('[name=goal]').selectOption('valuation');
  await page.locator('.hero-actions a[href="#lead-form-section"]').first().click();
  await form.locator('[type=submit]').click();
  await expect.poll(()=>values).toEqual([['sell','Недвижимость получена в наследство'],['valuation',null]]);
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,location.href]))).not.toContain('наследство');
});
