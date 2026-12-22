export const SEARCH_CATEGORIES = Object.freeze({
  all: "Все типы",
  apartments: "Квартиры",
  houses: "Дома",
  lands: "Участки",
  commercial: "Коммерция",
  parking: "Гаражи и парковка"
});

const TYPE_TO_CATEGORY = Object.freeze({
  apartment: "apartments",
  "apartment-secondary": "apartments",
  "apartment-newbuild": "apartments",
  "new-house": "houses",
  "house-new": "houses",
  "resale-house": "houses",
  "house-secondary": "houses",
  "house-builder": "houses",
  land: "lands",
  commercial: "commercial",
  garage: "parking",
  "parking-space": "parking"
});

export function categoryForListing(item) {
  return TYPE_TO_CATEGORY[item?.type] || "";
}

export function isAvailableListing(item) {
  return Boolean(
    item &&
    item.verified === true &&
    item.status === "available" &&
    item.demo !== true &&
    item.isDemo !== true
  );
}
