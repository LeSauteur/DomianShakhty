import rules from './data/guide-offers.json' with { type: 'json' };
import { categoryForListing } from './listing-search.mjs';
import { districtFor, listingFacts } from './catalog-pump.mjs';
import { activeNewbuilds } from './newbuilds.mjs';

const facts = x => [x.title, x.description, ...(x.features || [])].join('. ');
const districts = { center: 'Центр', hbk: 'ХБК', mash: 'Машиносчётная' };
const tests = {
  developer: x => listingFacts(x).developer,
  new: x => ['house-new','new-house'].includes(x.type),
  ready: x => ['house-secondary','resale-house'].includes(x.type) && !/недостро|незаверш|под снос/iu.test(facts(x)),
  secondary: x => ['house-secondary','resale-house'].includes(x.type),
  land: x => Number.isFinite(x.landArea) && x.landArea > 0,
  budget: x => Number.isFinite(x.price) && x.price > 0 && x.price <= 3000000,
  gas: x => listingFacts(x).connected,
  heating: x => listingFacts(x).individual,
  ...Object.fromEntries(Object.keys(districts).map(key => [key, x => x.rooms === 1 && districtFor(x) === key && !/студи[яю]/iu.test(x.title)]))
};
const labels = { houses:'Дом', apartments:'Квартира', lands:'Участок', housing:'Жильё', complex:'ЖК' };

export function guideOffers(ctx, guide, inventory) {
  const rule = rules[guide.slug];
  function invalid() { throw new Error(`Некорректная подборка или место вставки: ${guide.slug}`); }
  if (!rule?.groups?.length || rule.groups.length > 3 || !guide.sections.some(s => s.id === rule.after)) invalid();
  const used = new Set();
  const groups = rule.groups.map(group => {
    const { category, location, criterion } = group;
    const complex = category === 'complex';
    const city = complex ? location : ctx.locations.find(l => l.slug === location)?.name;
    if (!city || !Object.hasOwn(labels, category) || (criterion !== undefined && !Object.hasOwn(tests, criterion))
      || (complex && (criterion || !['Ростов-на-Дону','Новочеркасск'].includes(city)))
      || Object.keys(group).some(k => !['category','location','criterion'].includes(k))) invalid();
    const label = [city, districts[criterion] || ({developer:'От застройщика',secondary:'Вторичный рынок'})[criterion] || labels[category]].join(' · ');
    const rows = complex ? activeNewbuilds(ctx.newbuilds).filter(x => x.city === city)
        .sort((a,b) => Number(b.sales.status === 'confirmed') - Number(a.sales.status === 'confirmed') || Number(!!b.floorplans?.length) - Number(!!a.floorplans?.length) || a.slug.localeCompare(b.slug))
      : inventory.filter(x => x.location === location && (category === 'housing' ? ['apartments','houses'].includes(categoryForListing(x)) : categoryForListing(x) === category)
        && (!criterion || tests[criterion](x)));
    const cards = [];
    for (const x of rows) {
      const key = complex ? 'complex/'+x.slug : x.id;
      if (!key || used.has(key)) continue;
      used.add(key);
      const detail = criterion === 'heating' ? (listingFacts(x).aogv ? 'АОГВ' : 'Индивидуальное отопление, уточните оборудование') : '';
      cards.push({ x, complex, label, detail });
    }
    const params = new URLSearchParams({ city: location });
    if (!complex && category !== 'housing') params.set('type', category);
    if (criterion === 'budget') params.set('priceMax','3000000');
    if (districts[criterion]) { params.set('district',criterion); params.set('rooms','1'); }
    if (['developer','gas','heating'].includes(criterion)) params.set('quick', criterion === 'heating' ? 'individual' : criterion);
    const href = (complex ? 'newbuilds.html?' : 'catalog.html?') + params;
    const caption = location === 'kamenolomni' && category === 'houses' && !criterion ? 'Смотреть все дома в Каменоломнях'
      : (complex ? 'ЖК' : ({houses:'Дома',apartments:'Квартиры',housing:'Все объекты',lands:'Участки'})[category]) + ' · ' + city + (districts[criterion] ? ' · ' + districts[criterion] : '') + ' в каталоге';
    return { city, label, cards, href, caption };
  });
  const limit = groups.length === 1 ? 3 : 1;
  const markets = rule.groups.map(g => g.category === 'complex' || ['new','developer'].includes(g.criterion) ? 'primary' : ['secondary','ready'].includes(g.criterion) ? 'secondary' : '');
  return { ...rule, market: new Set(markets).size === 1 ? markets[0] : '', groups, visible:groups.flatMap(g => g.cards.slice(0,limit)) };
}
