import rules from './data/guide-offers.json' with { type: 'json' };
import { categoryForListing } from './listing-search.mjs';
import { districtFor } from './catalog-pump.mjs';
import { activeNewbuilds } from './newbuilds.mjs';

const facts = x => [x.title, x.description, ...(x.features || [])].join('. ');
const districts = { center: 'Центр', hbk: 'ХБК', mash: 'Машиносчётная' };
const tests = {
  developer: x => /от (?:аккредитованного )?застройщика/iu.test(facts(x)) && !/не от /iu.test(facts(x)),
  new: x => ['house-new','new-house'].includes(x.type),
  ready: x => ['house-secondary','resale-house'].includes(x.type) && !/недостро|незаверш|под снос/iu.test(facts(x)),
  secondary: x => ['house-secondary','resale-house'].includes(x.type),
  land: x => Number.isFinite(x.landArea) && x.landArea > 0,
  budget: x => Number.isFinite(x.price) && x.price > 0 && x.price <= 3000000,
  gas: x => /дом газифицирован|газовое отопление|в дом завед[её]н[ы]? газ|газ подключ[её]н/iu.test(facts(x))
    && !/не подключ|отключ[её]н|газ по меже|газ на улице|возможн.{0,30}газ/iu.test(facts(x)),
  heating: x => /индивидуальн(?:ое|ым) (?:газов(?:ое|ым) )?отоплен|аогв/iu.test(facts(x))
    && !/нет индивидуального|без аогв|не установ/iu.test(facts(x)),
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
    const rows = complex ? activeNewbuilds(ctx.newbuilds).reverse().filter(x => x.city === city)
      : inventory.filter(x => x.location === location && (category === 'housing' ? ['apartments','houses'].includes(categoryForListing(x)) : categoryForListing(x) === category)
        && (!criterion || tests[criterion](x)));
    const cards = [];
    for (const x of rows) {
      const key = complex ? 'complex/'+x.slug : x.id;
      if (!key || used.has(key)) continue;
      used.add(key);
      const detail = criterion === 'heating' ? (/аогв/iu.test(facts(x)) ? 'АОГВ' : 'Индивидуальное отопление, уточните оборудование') : '';
      cards.push({ x, complex, label, detail });
    }
    return { city, label, cards };
  });
  const limit = groups.length === 1 ? 3 : 1;
  return { ...rule, groups, visible:groups.flatMap(g => g.cards.slice(0,limit)), rest:groups.flatMap(g => g.cards.slice(limit)) };
}
