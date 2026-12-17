import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { priceStats } from '../src/move.mjs';
import { createContext, renderGuide } from '../src/templates.mjs';

const read = file => fs.readFileSync(file, 'utf8');
const data = key => JSON.parse(read('src/data/' + key + '.json'));
const guides = data('guides');

test('price reference uses unique public local offers and valid dates', () => {
  const type = 'house-secondary';
  const base = { type, location:'shakhty', verified:true, status:'available', updatedAt:'2026-12-01' };
  const rows = [90, 10, 30, 50, 20, 100].map((price, i) => ({...base, price, id:String(i)}));
  for (let i=0; i<5; i++) assert.equal(priceStats(rows.slice(0,i), type).median, null);
  assert.equal(priceStats(rows.slice(0,5), type).median, 30);
  const excluded = [{location:'ayutinskiy'}, {verified:false}, {status:'sold'}, {price:null}, {type:'house-new'}];
  rows[2].updatedAt = '2026-02-31';
  rows[4].updatedAt = '2026-12-04';
  assert.deepEqual(priceStats([...rows, rows[1], ...excluded.map((v,i) => ({...base, id:'x'+i, price:2, ...v}))], type),
    { count:6, median:40, date:'2026-12-04' });
});

test('article examples disappear on withdrawal while the guide and request stay', () => {
  const guide = guides.find(g => g.slug === 'kvartira-ili-dom-v-shakhtah');
  const item = data('listings').find(i => i.id === guide.exampleIds[0]);
  const site = JSON.parse(read('site.config.json'));
  const render = status => renderGuide(createContext(site, {
    locations:data('locations'), team:data('team'), pages:data('pages'), guides,
    listings:[{...item,id:guide.exampleIds[0],verified:true,status,title:'Пример'}]
  }),guide);
  assert.match(render('available'), /data-guide-examples/);
  const hidden = render('sold');
  assert.doesNotMatch(hidden,/data-guide-examples/);
  assert.ok(hidden.includes(guide.answer) && hidden.includes(guide.leadLabel));
});

test('topic pages are linked, canonical and retain editorial sections and sources', () => {
  const index = read('dist/guides/index.html');
  const topics = guides.filter(g => g.leadLabel);
  assert.ok(topics.length >= 11);
  const pages = [...data('pages').map(x=>x.path), 'newbuilds.html', ...data('locations').map(l=>'locations/'+l.slug+'.html'),
    ...guides.map(g=>'guides/'+g.slug+'.html')].map(path=>[path,read('dist/'+path)]);
  for (const g of topics) {
    const path = 'guides/'+g.slug+'.html';
    const html = read('dist/'+path);
    assert.equal(index.split('href="/'+path+'"').length,2,g.slug);
    assert.ok(pages.some(([url,body])=>url!==path && body.includes('href="/'+path+'"')),g.slug);
    assert.ok(html.includes('rel="canonical" href="'+new URL(path,JSON.parse(read('site.config.json')).productionOrigin).href+'"'),g.slug);
    assert.match(html, /"@type":\s*"Article"/);
    assert.equal(html.split('id="lead-form-section"').length,2);
    for(const section of g.sections) assert.ok(html.includes('id="'+section.id+'"'),g.slug);
    for(const source of g.sources) assert.ok(html.includes(source.url.replaceAll('&','&amp;')),g.slug);
    assert.ok(read('dist/sitemap.xml').includes('/'+path+'</loc>'));
  }
});
