import config from "./data/district-map.json" with { type: "json" };
import evidence from "./data/map-geography.json" with { type: "json" };
import { isAvailableListing, categoryForListing, SEARCH_CATEGORIES } from "./listing-search.mjs";

export const FALLBACK_GROUPS = Object.freeze([
  { key: "other-shakhty", name: "Другие объекты в Шахтах", kind: "city" },
  { key: "other-territories", name: "Другие населённые пункты", kind: "territories" },
  { key: "unknown-geography", name: "Без точного местоположения", kind: "unknown" }
]);
export const mapDistricts = [...config.districts, ...evidence.extraDistricts].map(d => ({ ...d, kind: "point" }));
export const catalogDistricts = [...mapDistricts, ...FALLBACK_GROUPS];
const known = new Set(catalogDistricts.map(d => d.key));
const normalize = value => String(value || "").toLocaleLowerCase("ru").replaceAll("ё", "е").replace(/\s+/gu, " ").trim();
const aliases = d => (d.aliases || d.match?.address || []).map(normalize);
const manual = new Map(evidence.overrides.map(rule => [rule.id, rule]));
const cityLocations = new Set(["shakhty", "ayutinskiy", "atyukhta"]);
const point = d => d.kind === "point" || mapDistricts.some(p => p.key === d.key);

// Exact named address components, not substring matches: "ул. Центральная"
// and "ул. Артёма" must not imply a district. Explicit locality wins.
function addressParts(value) {
  return normalize(value).split(/[,;\/]/u).map(part => part.trim()
    .replace(/^(?:район|р-н|мкр\.?|микрорайон|поселок|пос\.|п\.)\s+/u, ""))
    .filter(part => part && !/^(?:ул\.|улица |пер\.|переулок |просп\.|проспект |пр-кт )/u.test(part));
}
export function matchingDistricts(item, districts = mapDistricts) {
  if (!item || !cityLocations.has(item.location) && item.location !== "kamenolomni") return [];
  const parts = addressParts(item.address);
  return districts.filter(d => {
    if (!point(d)) return false;
    if ((d.match?.location || []).includes(item.location)) return true;
    if (!cityLocations.has(item.location)) return false;
    const tokens = aliases(d).map(s => s.replace(/^(?:район|поселок)\s+/u, ""));
    return parts.some(part => tokens.includes(part) ||
      (d.key === "center" && /^(?:центр города|центральная часть города|рядом с гимназией №10|гимназией №10)$/u.test(part)));
  });
}

function containsPoint([lon, lat], polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function classifyListing(item, districts = mapDistricts) {
  const validKeys = new Set([...districts, ...FALLBACK_GROUPS].map(d => d.key));
  const result = (key, reason) => ({ key, reason });
  if (!item.location || item.location === "unspecified") return result("unknown-geography", "no-confirmed-locality");
  const rule = manual.get(item.id);
  if (rule && rule.source && normalize(rule.address) === normalize(item.address) && validKeys.has(rule.district)) return result(rule.district, "verified-address");
  if (item.location === "kamenolomni" && validKeys.has("kamen")) return result("kamen", "locality");
  if (!cityLocations.has(item.location)) return result("other-territories", "outside-map");
  // These optional data structures must be explicitly verified before use.
  const geo = item.geography;
  if (geo?.verified === true && Number.isFinite(geo.lat) && Number.isFinite(geo.lon)) {
    const hits = evidence.districtBoundaries.filter(b => b.source && validKeys.has(b.key) && containsPoint([geo.lon, geo.lat], b.polygon));
    if (hits.length === 1) return result(hits[0].key, "verified-point-in-boundary");
    if (hits.length > 1) return result("other-shakhty", "ambiguous-boundary");
  }
  if (geo?.verified === true && districts.some(d => d.key === geo.district)) return result(geo.district, "verified-structured-district");
  const streets = evidence.streetHouses.filter(r => r.source && validKeys.has(r.district) && normalize(r.address) === normalize(item.address));
  if (streets.length === 1) return result(streets[0].district, "verified-street-house");
  const matches = matchingDistricts(item, districts);
  if (matches.length === 1) return result(matches[0].key, "explicit-address");
  return result("other-shakhty", matches.length > 1 ? "ambiguous-district" : "district-unconfirmed");
}

export function geographicInventory(listings, districts = mapDistricts) {
  const groups = [...districts, ...FALLBACK_GROUPS].map(d => ({
    ...d, listingIds: [], count: 0, byType: Object.fromEntries(Object.keys(SEARCH_CATEGORIES).map(k => [k, { count: 0, min: null, max: null }])), territories: {}
  }));
  const byKey = new Map(groups.map(g => [g.key, g]));
  const seen = new Set();
  for (const item of listings.filter(isAvailableListing)) {
    if (!item.id || seen.has(item.id)) throw new Error(`Карта районов: повтор объявления ${item.id}`);
    seen.add(item.id);
    const group = byKey.get(classifyListing(item, districts).key);
    if (!group || !known.has(group.key) && !districts.some(d => d.key === group.key)) throw new Error(`Карта районов: неизвестная группа ${item.id}`);
    const category = categoryForListing(item);
    if (!category || !group.byType[category]) throw new Error(`Карта районов: неизвестный тип ${item.id}`);
    group.listingIds.push(item.id);
    group.count++;
    for (const key of ["all", category]) {
      const row = group.byType[key];
      row.count++;
      if (Number.isFinite(item.price) && item.price > 0) {
        row.min = row.min == null ? item.price : Math.min(row.min, item.price);
        row.max = row.max == null ? item.price : Math.max(row.max, item.price);
      }
    }
    if (group.key === "other-territories") {
      const territory = item.location === "shakhty" ? "october-district" : item.location;
      group.territories[territory] ||= {};
      for (const k of ["all", category]) group.territories[territory][k] = (group.territories[territory][k] || 0) + 1;
    }
  }
  if (groups.reduce((sum, d) => sum + d.count, 0) !== seen.size || groups.flatMap(d => d.listingIds).length !== seen.size)
    throw new Error("Карта: неполный или повторный учёт доступных объявлений");
  return groups;
}
export const isMapDistrict = key => mapDistricts.some(d => d.key === key);
