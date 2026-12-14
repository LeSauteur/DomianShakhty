import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateNewbuilds, activeNewbuilds, publishedNewbuilds, hasCurrentPrice } from '../src/newbuilds.mjs';
import { maskApprovedRegionalGeography } from '../_tools/approved-regional-content.mjs';
import { homeSpecials } from '../src/home-pump.mjs';
import { renderRegionalCard } from '../src/regional-newbuilds.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const catalog=read('src/data/newbuilds.json'), developers=read('src/data/developers.json');

test('homepage promotes verified primary availability and excludes unverified or archived projects',()=>{
  const first=catalog.items.find(i=>i.verified && i.cover && i.sales.status==='confirmed');
  const eligible={...first,slug:'eligible',completeness:{state:'partial'}};
  const items=[{...eligible,slug:'hidden',verified:false,completeness:{state:'complete'}},{...eligible,slug:'archived',sales:{status:'completed'}},{...eligible,slug:'unknown-sales',sales:{status:'unknown'}},eligible];
  const html=homeSpecials({listings:[],newbuilds:{items},href:v=>v},()=>'',(_,i)=>`<article>${i.slug}</article>`);
  assert.match(html,/<article>eligible<\/article>/);
  assert.doesNotMatch(html,/<article>(?:hidden|archived|unknown-sales)<\/article>/);
  assert.match(html,/href="newbuilds.html"/);
});

test('publication requires primary identity evidence and separately sourced availability',()=>{
  assert.doesNotThrow(()=>validateNewbuilds(catalog,developers));
  const item=catalog.items.find(i=>i.verified), minimal=()=>({items:[structuredClone(item)]});
  let c=minimal(); delete c.items[0].verified;
  assert.equal(publishedNewbuilds(c).length,0);
  c=minimal();c.items[0].sources=c.items[0].sources.map(s=>({...s,type:'aggregator'}));
  assert.throws(()=>validateNewbuilds(c,developers),/evidence|verification/);
  c=minimal();c.items[0].sales={status:'confirmed',sourceUrl:'https://example.com/no-evidence'};
  assert.throws(()=>validateNewbuilds(c,developers),/sales source/);
  c=minimal();c.items[0].legalDeveloperIds=['unrelated-entity'];
  assert.throws(()=>validateNewbuilds(c,developers),/legal developer/);
  c=minimal();c.items[0].class='бизнес';c.items[0].sources=c.items[0].sources.map(s=>({...s,fields:s.fields.filter(f=>f!=='class')}));
  assert.throws(()=>validateNewbuilds(c,developers),/evidence for class/);
  c=minimal();c.items.push(structuredClone(item));
  assert.throws(()=>validateNewbuilds(c,developers),/Duplicate/);
});

test('construction completion does not imply primary availability; expired promotions disappear',()=>{
  const ready={verified:true,construction:{status:'ready'},sales:{status:'unknown'}};
  assert.equal(activeNewbuilds({items:[ready]}).length,1);
  for(const status of ['completed','secondary_only'])assert.equal(activeNewbuilds({items:[{...ready,sales:{status}}]}).length,0);
  assert.equal(activeNewbuilds({items:[{...ready,construction:{status:'suspended'}}]}).length,0);
  const i={price:{value:2687500,verified:true,validUntil:'2026-12-31'}};
  assert.equal(hasCurrentPrice(i,'2026-12-14'),true);
  assert.equal(hasCurrentPrice(i,'2027-01-01'),false);
  assert.equal(hasCurrentPrice({price:{value:2000000,verified:false}},'2026-12-14'),false);
  const archived=catalog.items.find(i=>i.verified && i.sales.status==='completed');
  const html=renderRegionalCard({href:p=>'/'+p,developers},archived,{catalogPicture:()=>''});
  assert.match(html,/product-quality[^>]*>Продажи завершены<\/span>/);
});

test('every project and company has a canonical route, while research never enters the sitemap',()=>{
  const sitemap=fs.readFileSync('dist/sitemap.xml','utf8');
  const index=fs.readFileSync('dist/newbuilds.html','utf8');
  for(const i of catalog.items){
    const route=`newbuilds/${i.slug}.html`,exists=fs.existsSync('dist/'+route);
    assert.equal(sitemap.includes('/'+route+'</loc>'),i.verified===true,route);
    assert.equal(exists,i.verified===true || i.legacyPublished===true,route);
    if(!i.verified && exists){const html=fs.readFileSync('dist/'+route,'utf8');assert.match(html,/noindex,follow/);assert.doesNotMatch(html,/product-card__price|catalog-gallery__grid/);}
    if(i.verified){const html=fs.readFileSync('dist/'+route,'utf8');assert.match(html,/Сведения и документы/);assert.match(html,/Уточняйте стоимость|Проверено/);}
  }
  assert.equal((index.match(/data-product-card/g)||[]).length,activeNewbuilds(catalog).length);
  for(const d of developers.items.filter(d=>catalog.items.some(i=>i.verified&&i.developerId===d.id))){
    const html=fs.readFileSync(`dist/developers/${d.slug}.html`,'utf8');
    assert.equal((html.match(/<h1\b/g)||[]).length,1);
    for(const i of catalog.items.filter(i=>i.verified&&i.developerId===d.id))assert.ok(html.includes('/newbuilds/'+i.slug+'.html'));
  }
});

test('geography regressions and unrelated donor text remain detectable',()=>{
  for(const slug of ['luna','temp','puls'])assert.equal(catalog.items.find(i=>i.slug===slug).city,'Батайск');
  assert.equal(catalog.items.find(i=>i.slug==='stolicyno').city,'Аксай');
  assert.equal(catalog.items.find(i=>i.slug==='aviator').city,'Ростов-на-Дону');
  const city=catalog.items.find(i=>i.slug==='ataman-novocherkassk').city;
  assert.equal(maskApprovedRegionalGeography('dist/about.html',city),city);
  assert.notEqual(maskApprovedRegionalGeography('dist/newbuilds.html',city),city);
  const donorName='Domian'+'Kvartal';
  assert.equal(maskApprovedRegionalGeography('dist/newbuilds.html',donorName),donorName);
});
