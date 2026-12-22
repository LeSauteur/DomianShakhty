import { categoryForListing, isAvailableListing } from './listing-search.mjs';
import { classifyListing, isMapDistrict } from './map-geography.mjs';

const text = item => [item.material, item.description, ...(item.features || [])].join(' ').toLocaleLowerCase('ru');
function renovated(item) {
  const details = [item.title, text(item)].join(' ').toLowerCase();
  if (/(?:без|под|требует|требуется|нужен|нуждается в|не сделан|предстоит) (?:[а-яё-]+ ){0,2}(?:евро)?ремонт/u.test(details)) return false;
  return /(?:^|[\s,])(?:евро)?ремонт(?:ом)?(?:[.,\s]|$)/u.test(details);
}

function brickHome(item) {
  if (!['houses', 'apartments'].includes(categoryForListing(item))) return false;
  if (item.material?.trim()) return /^кирпич(?:ный дом)?$/iu.test(item.material.trim());
  return /(?:^|[\s,])кирпичн(?:ый дом|ого дома|ом доме)(?:[\s.,]|$)/iu.test([item.title, text(item)].join(' '));
}

// Only complete statements in the listing itself may supply legacy evidence.
export function listingFacts(item) {
  const sources = [item.title, item.description, ...(item.features || [])].filter(Boolean);
  const claims = sources.flatMap(value => value.split(/[.;!\n]/).map(s => s.trim().toLowerCase().replaceAll('ё', 'е')));
  const states = pattern => claims.some(s => pattern.test(s));
  const negative = states(/отключ|по меже|возможн|не подключ|без газа|нет газа|газ на улице|не газифиц|нет отопления|без отопления/);
  const connected = item.gasConnected ?? (!negative && states(/^(дом газифицирован|газ подключен|в дом заведен газ)$/));
  const developer = item.developerSale ?? (!states(/не от застройщика|от собственника/) && states(/^(дом |продажа )?от (аккредитованного )?застройщика$/));
  const heating = item.heating ?? (!states(/без отопления|нет отопления|отключ|не установ/) &&
    (states(/^индивидуальное газовое отопление$/) ? 'individual-gas' : states(/^индивидуальное отопление$/) ? 'individual' : ''));
  const aogv = item.heatingEquipment === 'aogv' && item.gasConnected !== false && !['central','none'].includes(heating);
  const individual = aogv || heating === 'individual' || (heating === 'individual-gas' && item.gasConnected !== false);
  return { connected, developer, individual, aogv };
}
export const QUICK_FILTERS = [
  { key: 'budget', label: 'До 2,5 млн', test: item => Number.isFinite(item.price) && item.price <= 2500000 },
  { key: 'renovated', label: 'С ремонтом', test: renovated },
  { key: 'gas', label: 'Газ подключён', test: item => listingFacts(item).connected },
  { key: 'individual', label: 'Индивидуальное отопление', test: item => listingFacts(item).individual },
  { key: 'developer', label: 'От застройщика', test: item => listingFacts(item).developer },
  { key: 'brick', label: 'Кирпичный дом', test: brickHome },
  { key: 'izhs', label: 'Участки ИЖС', test: item => categoryForListing(item) === 'lands' && /ижс/u.test(text(item)) },
  { key: 'center', label: 'Рядом с центром', test: item => /центре|центром|(?:район|р-н)\s+центр/iu.test(item.address || '') || (item.features || []).some(f => /^(?:центр$|центральн\S* локаци)/iu.test(f)) }
];
export const SCENARIOS = [
  { key: 'first', label: 'Первая квартира', test: item => categoryForListing(item) === 'apartments' && [0, 1].includes(item.rooms) },
  { key: 'ready', label: 'С ремонтом — заезжай и живи', test: item => ['apartments', 'houses'].includes(categoryForListing(item)) && QUICK_FILTERS.find(f => f.key === 'renovated').test(item) },
  { key: 'family', label: 'Для семьи', test: item => categoryForListing(item) === 'houses' || (categoryForListing(item) === 'apartments' && item.rooms >= 3) },
  { key: 'own-land', label: 'Земля под свой дом', test: item => categoryForListing(item) === 'lands' && QUICK_FILTERS.find(f => f.key === 'izhs').test(item) }
];
export const quickKeys = item => QUICK_FILTERS.filter(f => f.test(item)).map(f => f.key);
export const scenarioKeys = item => SCENARIOS.filter(f => f.test(item)).map(f => f.key);
export const districtFor = item => isAvailableListing(item) ? classifyListing(item).key : '';
export function filterCatalog(listings, filters = {}) {
  return listings.filter(isAvailableListing).filter(item =>
    (!filters.quick || quickKeys(item).includes(filters.quick)) &&
    (!filters.scenario || scenarioKeys(item).includes(filters.scenario)) &&
    (!filters.district || districtFor(item) === filters.district) &&
    (!filters.type || filters.type === 'all' || categoryForListing(item) === filters.type) &&
    (filters.priceMax == null || (Number.isFinite(item.price) && item.price <= Number(filters.priceMax)))
  );
}
export function cityInventory(items) {
  // Stable sort preserves intake order within each tier.
  const rank = item => {
    const group = item.location === 'shakhty' ? 0 : !item.location || item.location === 'unspecified' ? 4 : 2;
    return group + (item.price > 0 && item.image?.src && item.address?.trim() ? 0 : 1);
  };
  return items.slice().sort((a, b) => rank(a) - rank(b));
}

// Intake appends records. Edits keep their position, including same-day batches.
export const newestListings = (listings, limit = 6) => listings.filter(isAvailableListing).reverse().slice(0, limit);

// Keep the type in the spoken code: apartment 05 and house 05 must differ.
export function listingCode(item) {
  const match = item.id.match(/^shk-([ahcl])(\d+)/u);
  return match ? `Ш-${{ a: 'К', h: 'Д', c: 'КО', l: 'У' }[match[1]]}${match[2]}` : item.id === 'dom-chistovaya-kamenolomni' ? 'Ш-КМ01' : `Ш-${item.id}`;
}
export function unitPrice(item) {
  if (!Number.isFinite(item.price) || item.price <= 0) return null;
  const land = categoryForListing(item) === 'lands';
  const area = land ? item.landArea : item.area;
  if (!Number.isFinite(area) || area <= 0) return null;
  if (!land && !['apartments', 'houses'].includes(categoryForListing(item))) return null;
  return { value: Math.round(item.price / area), unit: land ? 'сотку' : 'м²' };
}
export function similarListings(listings, current, limit = 3) {
  const key = districtFor(current);
  const district = isMapDistrict(key) ? key : '';
  const category = categoryForListing(current);
  if (!category || !current.location || current.location === 'unspecified') return [];
  const delta = (item, key) => item[key] > 0 && current[key] > 0 ? Math.abs(item[key] / current[key] - 1) : null;
  const keys = category === 'apartments' ? ['rooms', 'area'] : category === 'houses' ? ['area', 'landArea'] : [category === 'lands' ? 'landArea' : 'area'];
  return newestListings(listings, Infinity)
    .filter(item => item.location === current.location && item.id !== current.id && categoryForListing(item) === category)
    .map(item => ({ item, near: Boolean(district && districtFor(item) === district), price: delta(item,'price'),
      features: keys.reduce((score,key) => score + (delta(item,key) ?? 1), 0) }))
    .filter(({ item, near, price }) => (price === null ? near : price <= .30 + Number.EPSILON)
      && (delta(item, keys.at(-1)) ?? 0) <= 1
      && (delta(item, 'area') ?? 0) <= .6
      && (category !== 'apartments' || item.rooms == null || current.rooms == null || Math.abs(item.rooms - current.rooms) <= 1))
    .sort((a,b) => b.near - a.near || (a.price ?? 1) - (b.price ?? 1) || a.features - b.features)
    .slice(0, limit).map(row => row.item);
}
