import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateNewbuilds, activeNewbuilds, publishedNewbuilds, isPublishedNewbuild, reviewNewbuilds, hasApprovedCover, hasCurrentPrice, constructionLabels, salesLabels } from '../src/newbuilds.mjs';
import { maskApprovedRegionalGeography } from '../_tools/approved-regional-content.mjs';
import { homeSpecials } from '../src/home-pump.mjs';
import { renderRegionalCard } from '../src/regional-newbuilds.mjs';
import { publicCopy } from '../src/public-copy.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const catalog=read('src/data/newbuilds.json'), developers=read('src/data/developers.json');
const site=read('site.config.json');

test('homepage promotes verified primary availability and excludes unverified or archived projects',()=>{
  const first=catalog.items.find(i=>i.verified && i.cover && i.sales.status==='confirmed');
  const eligible={...first,completeness:{state:'partial'}};
  const items=[{...eligible,slug:'hidden',verified:false,completeness:{state:'complete'}},{...eligible,slug:'archived',sales:{status:'completed'}},{...eligible,slug:'unknown-sales',sales:{status:'unknown'}},eligible];
  const html=homeSpecials({listings:[],newbuilds:{items},href:v=>v},()=>'',(_,i)=>`<article>${i.slug}</article>`);
  assert.ok(html.includes(`<article>${eligible.slug}</article>`));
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
  const ready={...publishedNewbuilds(catalog)[0],construction:{status:'ready'},sales:{status:'unknown'}};
  assert.equal(activeNewbuilds({items:[ready]}).length,1);
  for(const status of ['completed','secondary_only'])assert.equal(activeNewbuilds({items:[{...ready,sales:{status}}]}).length,0);
  assert.equal(activeNewbuilds({items:[{...ready,construction:{status:'suspended'}}]}).length,0);
  const i={price:{value:2687500,verified:true,validUntil:'2026-12-31'}};
  assert.equal(hasCurrentPrice(i,'2026-12-14'),true);
  assert.equal(hasCurrentPrice(i,'2027-01-01'),false);
  assert.equal(hasCurrentPrice({price:{value:2000000,verified:false}},'2026-12-14'),false);
  const archived={...publishedNewbuilds(catalog)[0],sales:{status:'completed'}};
  const html=renderRegionalCard({href:p=>'/'+p,developers},archived,{catalogPicture:()=>''});
  assert.match(html,/product-quality[^>]*>Продажи завершены<\/span>/);
  const expired = { ...ready, price: { ...i.price, validUntil: '2000-01-01', scope: 'Условия завершённой акции' } };
  const expiredCard = renderRegionalCard({href:p=>'/'+p,developers},expired,{catalogPicture:()=>''});
  assert.match(expiredCard, /Уточняйте стоимость/u);
  assert.doesNotMatch(expiredCard, /2\s687\s500|Акция до|Условия завершённой акции/u);
});

test('every project and company has a canonical route, while research never enters the sitemap',()=>{
  const sitemap=fs.readFileSync('dist/sitemap.xml','utf8');
  const index=fs.readFileSync('dist/newbuilds.html','utf8');
  for(const i of catalog.items){
    const route=`newbuilds/${i.slug}.html`,exists=fs.existsSync('dist/'+route);
    assert.equal(sitemap.includes('/'+route+'</loc>'),isPublishedNewbuild(i),route);
    assert.equal(exists,isPublishedNewbuild(i) || i.legacyPublished===true,route);
    if(!isPublishedNewbuild(i) && exists){const html=fs.readFileSync('dist/'+route,'utf8');assert.match(html,/noindex,follow/);assert.doesNotMatch(html,/product-card__price|catalog-gallery__grid|data-product-card/);}
    if(isPublishedNewbuild(i)){const html=fs.readFileSync('dist/'+route,'utf8');assert.match(html,/Сведения и документы/);assert.match(html,/Уточняйте стоимость|Проверено/);}
  }
  assert.equal((index.match(/data-product-card/g)||[]).length,activeNewbuilds(catalog).length);
  for(const d of developers.items.filter(d=>d.verified)){
    const html=fs.readFileSync(`dist/developers/${d.slug}.html`,'utf8');
    assert.equal((html.match(/<h1\b/g)||[]).length,1);
    const projects=publishedNewbuilds(catalog).filter(i=>i.developerId===d.id);
    assert.equal(sitemap.includes(`/developers/${d.slug}.html</loc>`),projects.length>0);
    if(!projects.length)assert.match(html,/noindex,follow/);
    for(const i of projects)assert.ok(html.includes('/newbuilds/'+i.slug+'.html'));
    for(const i of reviewNewbuilds(catalog))assert.ok(!html.includes('/newbuilds/'+i.slug+'.html'),i.slug);
  }
});

test('published projects describe real floorplans, local service and current price terms', () => {
  const readHtml = route => fs.readFileSync(`dist/${route}`, 'utf8');
  const regionalCatalog = readHtml('newbuilds.html');
  const escapeHtml = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  for (const project of publishedNewbuilds(catalog)) {
    const route = `newbuilds/${project.slug}.html`;
    const html = readHtml(route);
    const title = html.match(/<title>([^<]+)<\/title>/u)?.[1];
    const description = html.match(/<meta name="description" content="([^"]+)">/u)?.[1];
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/u)[1])['@graph'];
    const service = graph.find(node => node['@type'] === 'Service');
    const office = graph.find(node => node['@type'] === 'RealEstateAgent');
    const floorplanSection = html.match(/<h2>Примеры планировок квартир<\/h2>([\s\S]*?)<\/section>/u)?.[1];
    const plans = (project.floorplans || []).filter(plan => plan.src);
    assert.ok(title?.includes(escapeHtml(project.title)) && title.includes(project.city), route);
    const city = project.city.replace(/[\\^$.*+?()[\]{}|]/gu, '\\$&');
    assert.equal([...title.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${city}(?![\\p{L}\\p{N}])`, 'giu'))].length, 1, route);
    assert.ok(description?.includes(constructionLabels[project.construction.status]), route);
    assert.ok(description.includes(salesLabels[project.sales.status]), route);
    for (const tag of ['property="og:title"', 'name="twitter:title"']) {
      assert.ok(html.includes(`<meta ${tag} content="${title}">`), route);
    }
    for (const tag of ['property="og:description"', 'name="twitter:description"']) {
      assert.ok(html.includes(`<meta ${tag} content="${description}">`), route);
    }
    assert.deepEqual(service.areaServed, [{ '@type': 'Place', name: project.city }], route);
    assert.ok(service.name.startsWith('Подбор квартиры') && service.name.includes(project.title), route);
    assert.equal(escapeHtml(service.description), publicCopy(description), route);
    assert.deepEqual(office.areaServed.map(place => place.name), site.serviceAreas, route);
    assert.equal(office.address.addressLocality, 'Шахты', route);
    assert.ok(!graph.some(node => ['Offer', 'AggregateRating', 'FAQPage'].includes(node['@type'])), route);

    assert.equal(Boolean(floorplanSection), plans.length > 0, route);
    assert.equal((floorplanSection?.match(/<figure>/gu) || []).length, plans.length, route);
    if (plans.length) {
      assert.match(title, /\| Планировки и условия покупки \| Домиан$/u, route);
      assert.match(description, /Планировки квартир/u, route);
      assert.match(floorplanSection, /catalog-plan-grid/u, route);
      for (const plan of plans) assert.ok(floorplanSection.includes(`href="/${plan.src}"`), route);
    } else {
      assert.doesNotMatch(`${title} ${description}`, /планиров/iu, route);
      assert.doesNotMatch(html, /Примеры планировок|Планировки на сайте пока не опубликованы/u, route);
    }

    const lead = html.match(/<section class="lead-section" id="lead-form-section">([\s\S]*?)<\/section>/u)?.[1];
    assert.ok(lead?.includes(escapeHtml(project.title)), route);
    if (site.web3formsAccessKey) {
      assert.ok(lead.includes(`data-origin-page="${route}"`), route);
      assert.ok(lead.includes(`<option value="${project.city}" selected>${project.city}</option>`), route);
      assert.match(lead, /name="privacy_consent"[^>]+required/u, route);
    }
    if (project.sales.status === 'unknown') {
      assert.match(html, /href="#lead-form-section">Проверить наличие квартир<\/a>/u, route);
    }
    if (!hasCurrentPrice(project)) {
      assert.match(html, /<strong>Уточняйте стоимость<\/strong>/u, route);
      assert.doesNotMatch(html, /Цена уточняется у застройщика/u, route);
    } else if (project.price.validUntil) {
      const developer = developers.items.find(item => item.id === project.developerId);
      const surfaces = [readHtml(`developers/${developer.slug}.html`)];
      if (activeNewbuilds(catalog).includes(project)) surfaces.push(regionalCatalog);
      const promoDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
        .format(new Date(`${project.price.validUntil}T12:00:00Z`));
      for (const surface of surfaces) {
        const cards = [...surface.matchAll(/<article class="product-card"[\s\S]*?<\/article>/gu)];
        const card = cards.find(([markup]) => markup.includes(`href="/${route}"`))?.[0];
        assert.ok(card?.includes(`Акция до ${promoDate} включительно.`), route);
        assert.ok(card.includes(escapeHtml(project.price.scope)), route);
      }
      assert.ok(html.includes(escapeHtml(project.price.scope)), route);
      assert.doesNotMatch(`${title} ${description}`, /₽|акци[яию]/iu, route);
    }
  }
});

test('public eligibility fails closed without an approved project-specific cover',()=>{
  const first=publishedNewbuilds(catalog)[0];
  assert.ok(first);
  for(const change of [i=>delete i.cover,i=>delete i.cover.publicationReview,i=>i.cover.publicationReview.status='review',i=>i.cover.src='assets/images/newbuilds/other/cover.webp',i=>i.cover.width=320,i=>i.cover.source_type='legacy',i=>i.cover.alt='',i=>i.cover.publicationReview.sourcePage='invalid',i=>i.cover.publicationReview.sha256='bad',i=>i.verified=false]){
    const i=structuredClone(first);change(i);
    assert.equal(isPublishedNewbuild(i),false);
    assert.equal(activeNewbuilds({items:[i]}).length,0);
    assert.throws(()=>renderRegionalCard({},i,{}),/unpublished/);
  }
  for(const i of publishedNewbuilds(catalog)){
    assert.equal(hasApprovedCover(i),true,i.slug);
    const html=fs.readFileSync(`dist/newbuilds/${i.slug}.html`,'utf8');
    assert.ok(html.includes(i.cover.src),i.slug);
    assert.doesNotMatch(html,/Фотографии комплекса уточняются|regional-no-photo/);
  }
  assert.doesNotMatch(fs.readFileSync('dist/newbuilds.html','utf8'),/Фотографии комплекса уточняются|regional-no-photo/);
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
