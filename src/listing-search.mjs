import { categoryForListing, isAvailableListing, SEARCH_CATEGORIES } from "./listing-core.mjs";
import { classifyListing } from "./map-geography.mjs";

export { categoryForListing, isAvailableListing, SEARCH_CATEGORIES };

export const NEARBY_AUTO_THRESHOLD = 6;

export function localLocationSlugs(locationSlug) {
  return locationSlug === "shakhty" ? ["shakhty", "ayutinskiy"] : [locationSlug];
}

function parsePrice(value) {
  if (value == null || value === "") return null;
  const normalized = String(value).replace(/[^0-9]/gu, "");
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function normalizeSearchFilters(input = {}) {
  const type = Object.hasOwn(SEARCH_CATEGORIES, input.type) ? input.type : "all";
  const priceMin = parsePrice(input.priceMin);
  const priceMax = parsePrice(input.priceMax);
  return {
    type,
    priceMin,
    priceMax,
    invalidRange: priceMin != null && priceMax != null && priceMin > priceMax
  };
}

export function listingMatchesFilters(item, filters) {
  if (!isAvailableListing(item) || filters.invalidRange) return false;
  if (filters.type !== "all" && categoryForListing(item) !== filters.type) return false;
  const hasPriceLimit = filters.priceMin != null || filters.priceMax != null;
  if (hasPriceLimit && !Number.isFinite(item.price)) return false;
  if (filters.priceMin != null && item.price < filters.priceMin) return false;
  if (filters.priceMax != null && item.price > filters.priceMax) return false;
  return true;
}

export function searchLocationInventory(listings, location, input = {}) {
  const filters = normalizeSearchFilters(input);
  const localSlugs = new Set(localLocationSlugs(location.slug));
  const nearbyOrder = Array.isArray(location.neighbors) ? location.neighbors : [];
  const nearbyRank = new Map(nearbyOrder.map((slug, index) => [slug, index]));
  const seen = new Set();
  const available = (Array.isArray(listings) ? listings : []).filter(isAvailableListing);
  const local = available.filter((item) => {
    if (seen.has(item.id) || !listingMatchesFilters(item, filters)) return false;
    // A verified district can be local to both the city and its district page.
    if (!localSlugs.has(item.location) &&
        !(location.slug === "ayutinskiy" && item.location === "shakhty" && classifyListing(item).key === "ayuta")) return false;
    seen.add(item.id);
    return true;
  });
  const nearby = available
    .filter((item) => nearbyRank.has(item.location) && !seen.has(item.id) && listingMatchesFilters(item, filters))
    .sort((left, right) => nearbyRank.get(left.location) - nearbyRank.get(right.location))
    .filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  return {
    filters,
    local,
    nearby,
    showNearbyAutomatically: local.length < NEARBY_AUTO_THRESHOLD && nearby.length > 0
  };
}
