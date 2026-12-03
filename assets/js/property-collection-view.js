import { areaFormat, base, element, listingActions, money, photo, statusLabel, territory } from "./property-tool-dom.js";
import { refreshComparisonControls } from "./property-comparison-state.js";

function agentCard(root, agent) {
  const profile = agent && `${base}/team/${agent.slug || agent.id}.html`;
  const portrait = agent?.image?.fallback
    ? photo({ ...agent.image, src: agent.image.fallback }, { loading: "eager" })
    : element("span", { class: "collection-agent__initials", "aria-hidden": "true" }, agent?.initials || "Д");
  const phone = agent?.phoneHref || root.dataset.officePhone;
  const number = agent?.phone || root.dataset.officePhoneLabel;
  return element("div", { class: "collection-agent" }, portrait,
    element("div", {},
      profile ? element("a", { class: "collection-agent__name", href: profile }, agent.name) : element("strong", {}, "Офис Домиан"),
      agent?.role ? element("p", {}, agent.role) : null,
      element("div", { class: "tool-actions" },
        element("a", { class: "text-link", href: phone }, `${agent?.phoneHref ? "Позвонить агенту" : "Позвонить в офис"} · ${number}`),
        agent?.email ? element("a", { class: "text-link", href: `mailto:${agent.email}` }, "Написать на email") : null
      ),
      agent?.maxPhone ? element("p", {}, `MAX: ${agent.maxPhone}`) : null
    )
  );
}

function listingCard(item, locations, preview) {
  const facts = [
    Number.isFinite(item.area) ? `${areaFormat.format(item.area)} м²` : null,
    item.rooms === 0 ? "Студия" : Number.isInteger(item.rooms) ? `${item.rooms} комн.` : null,
    Number.isFinite(item.landArea) ? `${areaFormat.format(item.landArea)} сот.` : null
  ].filter(Boolean);
  for (const feature of item.features || []) {
    if (facts.length >= 5) break;
    if (!/ориентир по платежу|м²|сот\.?\s*$/iu.test(feature) && !facts.includes(feature)) facts.push(feature);
  }
  const description = item.description || "";
  const summary = description.length > 230 ? `${description.slice(0, 230).replace(/\s+\S*$/u, "")}…` : description;
  return element("article", { class: "collection-card", "data-collection-id": item.id },
    element("div", { class: "collection-card__image" },
      photo(item.image),
      element("span", { class: "collection-status", "data-listing-status": item.status }, statusLabel(item))
    ),
    element("div", { class: "collection-card__body" },
      element("p", { class: "collection-location" }, item.address || territory(item, locations)),
      element(preview ? "h4" : "h3", {}, item.title),
      element("p", { class: "collection-price" }, Number.isFinite(item.price) ? money(item.price) : "Цена по запросу"),
      facts.length ? element("ul", { class: "collection-facts" }, ...facts.map(fact => element("li", {}, fact))) : null,
      summary ? element("p", { class: "collection-description" }, summary) : null,
      preview ? null : listingActions(item, { includeCompare: true })
    )
  );
}

export function renderCollection(root, nodes, collection, data, { preview = false } = {}) {
  const agent = data.team.get(collection.agentId);
  nodes.title.textContent = collection.title || "Персональная подборка";
  nodes.greeting.textContent = collection.greeting;
  nodes.greeting.hidden = !collection.greeting;
  nodes.agent.replaceChildren(agentCard(root, agent));
  const items = collection.ids.map(id => data.listings.get(id)).filter(Boolean);
  const missing = collection.ids.length - items.length;
  const notices = [];
  if (missing > 0) notices.push(`Объектов, которые больше недоступны в каталоге: ${missing}.`);
  if (!agent && !preview) notices.push("Профиль агента недоступен. Связаться можно с офисом.");
  nodes.notice.textContent = notices.join(" ");
  nodes.notice.hidden = notices.length === 0;
  nodes.grid.replaceChildren(...(items.length
    ? items.map(item => listingCard(item, data.locations, preview))
    : [element("p", {}, preview ? "Добавьте объекты для предварительного просмотра." : "В подборке больше нет доступных карточек.")]));
  if (!preview) refreshComparisonControls();
}
