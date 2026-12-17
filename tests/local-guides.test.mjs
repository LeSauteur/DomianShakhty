import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { priceStats } from '../src/move.mjs';
import { createContext, renderGuide, renderLocation } from '../src/templates.mjs';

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
  const item = data('listings').find(i => i.location === 'shakhty' && i.type.startsWith('apartment') && i.price > 0 && i.price <= 3000000);
  const site = JSON.parse(read('site.config.json'));
  const render = status => renderGuide(createContext(site, {
    locations:data('locations'), team:data('team'), pages:data('pages'), guides,
    listings:[{...item,verified:true,status,title:'Пример'}]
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

import { guideOffers } from '../src/guide-offers.mjs';
import { newestListings } from '../src/catalog-pump.mjs';
import { categoryForListing } from '../src/listing-search.mjs';

function fixture(listings) {
  return createContext(JSON.parse(read('site.config.json')), {
    locations:data('locations'), locationContent:data('location-content'), team:data('team'),
    pages:data('pages'), newbuilds:data('newbuilds'), guides, listings
  });
}
const links = html => Array.from(html.matchAll(/class="offer-card"[^>]+href="([^"]+)"/g), m => m[1]);

test('every guide contains a single numbered contents list and exact public offer links', () => {
  const ctx = fixture(data('listings'));
  for (const guide of guides) {
    const html = read('dist/guides/'+guide.slug+'.html');
    const result = guideOffers(ctx,guide,newestListings(ctx.listings,Infinity));
    assert.equal(html.split('class="guide-toc"').length,2);
    assert.doesNotMatch(html.match(/class="guide-toc".*?<\/nav>/)[0], /<a [^>]+>\d+[.)]\s/);
    assert.equal(html.split('id="lead-form-section"').length,2);
    assert.equal(html.split('data-guide-topic').length,ctx.site.web3formsAccessKey ? 2 : 1);
    assert.ok(html.includes(result.action),guide.slug);
    assert.ok(links(html).length <= 3);
    assert.deepEqual(links(html), result.visible.map(({x,complex}) =>
      complex ? '/newbuilds/'+x.slug+'.html' : '/listings/'+x.id+'.html'));
    for (const href of links(html)) assert.ok(fs.existsSync('dist'+href));
    for (const source of guide.publicationStyle === 'agency' ? [] : guide.sources) assert.ok(html.includes(source.url.replaceAll('&','&amp;')),guide.slug);
  }
});

test('append, withdrawal, move, price edit and same-day batch update generated offers', () => {
  const rows = newestListings(data('listings'),Infinity).filter(x=>x.location==='kamenolomni' && categoryForListing(x)==='houses').reverse();
  const base = rows.at(-1);
  const ctx = fixture(rows);
  const location = ctx.locations.find(l=>l.slug==='kamenolomni');
  const render = prefix => renderGuide(ctx,guides.find(g=>g.slug.startsWith(prefix)));
  const visible = prefix => links(render(prefix).split('<details>')[0]);
  const home = () => visible('dom-v-kamenolomnyah');
  const initial = home();
  const add = id => rows.push({...base,id});
  const path = id => '/listings/'+id+'.html';
  add('fresh');
  assert.equal(home()[0],path('fresh'));
  assert.ok(visible('iz-persianovki').includes(path('fresh')));
  assert.ok(renderLocation(ctx,location).includes('data-local-grid><article class="listing-card" data-location-listing data-search-scope="local" data-listing-id="fresh"'));
  for (const prefix of ['kvartira-','mezhevanie','dom-i-uchastok']) assert.ok(!links(render(prefix)).includes(path('fresh')));
  rows.at(-1).status='sold';
  assert.deepEqual(home(),initial);
  assert.ok(!links(render('dom-v-kamenolomnyah')).includes(path('fresh')));
  Object.assign(rows.at(-1),{status:'available',location:'shakhty'});
  assert.deepEqual(home(),initial);
  assert.ok(visible('podrabotannye').includes(path('fresh')));
  for (const id of ['one','two','three','four']) add(id);
  Object.assign(rows[0],{updatedAt:'2099-01-01',price:1});
  assert.deepEqual(home(),['four','three','two'].map(path));
  assert.deepEqual(links(render('dom-v-kamenolomnyah')), home());
  assert.equal(render('dom-v-kamenolomnyah'),render('dom-v-kamenolomnyah'));
});

import { listingFacts, similarListings } from '../src/catalog-pump.mjs';

test('guide facts require positive evidence and respect explicit negatives', () => {
  for (const description of ['Газ по меже','Газ отключён','Газ на улице','Возможно подключение газа','Нет газа']) {
    assert.equal(listingFacts({description}).connected,false);
  }
  assert.equal(listingFacts({description:'Дом газифицирован',gasConnected:false}).connected,false);
  assert.equal(listingFacts({description:'От застройщика',developerSale:false}).developer,false);
  assert.equal(listingFacts({type:'house-new'}).developer,false);
  assert.equal(listingFacts({heating:'individual'}).aogv,false);
  assert.equal(listingFacts({heatingEquipment:'aogv',heating:'central'}).individual,false);
  assert.equal(listingFacts({heating:'individual-gas',gasConnected:false}).individual,false);
  assert.equal(listingFacts({description:'Газ подключён'}).connected,true);
  assert.equal(listingFacts({description:'Индивидуальное отопление'}).individual,true);
});

test('budget and similar homes exclude unknown prices, other towns and implausible matches', () => {
  const base = {id:'base',type:'house-secondary',location:'shakhty',area:80,price:3000000,status:'available',verified:true};
  const items = [base, ...[{price:null},{price:0},{price:4500000},{location:'kamenolomni'},{area:300,price:3300000},{price:3100000}].map((o,i)=>({...base,...o,id:String(i)}))];
  const ctx=fixture(items);
  const guide=guides.find(g=>g.slug==='kvartira-ili-dom-v-shakhtah');
  const offers=guideOffers(ctx,guide,newestListings(items,Infinity));
  assert.deepEqual(offers.visible.map(c=>c.x.id),['base']);
  assert.deepEqual(similarListings(items,base).map(r=>r.id),['5']);
});
