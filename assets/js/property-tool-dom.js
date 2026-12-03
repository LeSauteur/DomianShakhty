export const base = window.DOMIAN_SITE_CONFIG?.basePath || "";

export function element(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children.filter(child => child != null));
  return node;
}

export const priceFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
export const areaFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 20 });
export const money = value => `${priceFormat.format(value)} ₽`;
export const statusLabel = item => ({ available: "Актуально", reserved: "Забронирован", sold: "Продан" })[item.status] || "Статус уточняется";
export const listingHref = item => `${base}/listings/${item.id}.html`;
export const territory = (item, locations) => locations.get(item.location) || "Территория уточняется";

export function photo(image, { sizes = "(max-width: 760px) calc(100vw - 32px), 32vw", loading = "lazy" } = {}) {
  if (!image?.src) return element("div", { class: "tool-image-placeholder" }, "Фото уточняется");
  const source = `${base}/${image.src}`;
  const img = element("img", { src: source, alt: image.alt || "", loading, decoding: "async", width: image.width, height: image.height });
  const small = source.replace(/-1200\.webp$/u, "-640.webp");
  if (small !== source) {
    img.srcset = `${small} 640w, ${source} ${image.width}w`;
    img.sizes = sizes;
  }
  return img;
}

export function listingActions(item, { includeCompare = false } = {}) {
  const details = listingHref(item);
  return element("div", { class: "tool-actions" },
    element("a", { href: details, class: "text-link", "aria-label": `Подробнее: ${item.title}` }, "Подробнее"),
    item.status === "available" ? element("a", { href: `${details}#lead-form-section`, class: "text-link", "aria-label": `Записаться на просмотр: ${item.title}` }, "Записаться на просмотр") : null,
    includeCompare ? element("button", { type: "button", class: "property-toggle", "data-compare-toggle": item.id, "aria-pressed": "false" }, "Сравнить") : null
  );
}
