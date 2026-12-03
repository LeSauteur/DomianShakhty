import { comparisonLimit } from "./property-tool-model.js";
import { comparisonIds, keepAvailableComparisons, onComparisonChange, removeFromComparison } from "./property-comparison-state.js";
import { areaFormat, element, listingActions, money, photo, statusLabel, territory } from "./property-tool-dom.js";

const missingText = "Не указано";
const notApplicable = Symbol("not applicable");
const positive = value => Number.isFinite(value) && value > 0;
const area = (value, units) => positive(value) ? `${areaFormat.format(value)} ${units}` : null;
const whole = value => Number.isInteger(value) ? String(value) : null;

const category = item => item.propertyFacts?.category;
const isLand = item => category(item) === "lands" || item.format === "commercial-land";
const isHousing = item => ["apartments", "houses"].includes(category(item));
const hasBuilding = item => !isLand(item) && item.type !== "parking-space";
const applies = (test, render) => item => test(item) ? render(item) : notApplicable;

const typeLabels = {
  apartment: "Квартира",
  "apartment-secondary": "Квартира · вторичка",
  "apartment-newbuild": "Квартира · новостройка",
  "new-house": "Новый дом",
  "house-new": "Новый дом",
  "resale-house": "Дом · вторичка",
  "house-secondary": "Дом · вторичка",
  "house-builder": "Дом от застройщика",
  land: "Земельный участок",
  commercial: "Коммерческая недвижимость",
  garage: "Гараж",
  "parking-space": "Машино-место"
};

const rows = [
  ["Цена", item => positive(item.price) ? money(item.price) : null, "price"],
  ["Цена за м²", applies(item => !isLand(item), item => positive(item.price) && positive(item.area) ? money(item.price / item.area) : null), "key"],
  ["Цена за м² участка", applies(isLand, item => positive(item.price) && positive(item.landArea) ? money(item.price / (item.landArea * 100)) : null), "key"],
  ["Общая площадь", applies(item => !isLand(item), item => area(item.area, "м²")), "key"],
  ["Комнаты", applies(isHousing, item => item.rooms === 0 && category(item) === "apartments" ? "Студия" : whole(item.rooms)), "key"],
  ["Площадь участка", applies(item => isLand(item) || ["houses", "commercial"].includes(category(item)) || positive(item.landArea), item => area(item.landArea, "сот.")), "key"],
  ["Тип недвижимости", item => item.format === "commercial-land" ? "Коммерческий участок" : typeLabels[item.type]],
  ["Статус", statusLabel],
  ["Район", item => item.propertyFacts?.district],
  ["Адрес", item => item.address],
  ["Этаж", applies(item => category(item) === "apartments" || category(item) === "commercial" && !isLand(item), item => whole(item.propertyFacts?.floor))],
  ["Этажность", applies(hasBuilding, item => whole(item.propertyFacts?.floors))],
  ["Материал", applies(hasBuilding, item => item.material)],
  ["Состояние", applies(hasBuilding, item => item.propertyFacts?.condition)],
  ["Основные характеристики", item => (item.features || []).filter(feature => !/^ориентир по платежу/iu.test(feature)), "key"]
];

function signatures(values) {
  return new Set(values.filter(value => value && value !== notApplicable && (!Array.isArray(value) || value.length))
    .map(value => Array.isArray(value) ? JSON.stringify([...value].sort()) : value));
}

function comparisonTable(items, data) {
  const validPrices = items.filter(item => positive(item.price)).map(item => item.price);
  const lowest = Math.min(...validPrices);
  const heading = element("tr", {}, element("th", { scope: "col" }, "Характеристика"),
    ...items.map(item => element("th", { scope: "col", "data-col": item.id },
      photo(item.image, { loading: "eager" }),
      element("p", { class: "collection-location" }, item.address || territory(item, data.locations)),
      element("p", { class: "comparison-title" }, item.title),
      listingActions(item),
      element("button", { class: "property-toggle", type: "button", "data-comparison-remove": item.id }, "Убрать из сравнения")
    )));
  const facts = rows.map(([label, render, emphasis]) => {
    const values = items.map(render);
    if (values.every(value => value === notApplicable)) return null;
    const different = emphasis === "price" ? new Set(validPrices).size > 1 : signatures(values).size > 1;
    return element("tr", { class: emphasis && different ? "comparison-difference" : "" },
      element("th", { scope: "row" }, label,
        emphasis && different ? element("span", { class: "comparison-difference__label" }, "Различается") : null),
      ...items.map((item, index) => {
        const value = values[index];
        const unavailable = !value || value === notApplicable || Array.isArray(value) && !value.length;
        const content = unavailable
          ? element("span", { class: "comparison-missing-value" }, value === notApplicable ? "Не применимо" : missingText)
          : Array.isArray(value) ? element("ul", {}, ...value.map(feature => element("li", {}, feature))) : value;
        let delta;
        if (emphasis === "price" && different && positive(item.price)) {
          delta = element("small", { class: "comparison-price-delta" }, item.price === lowest ? "Самая низкая цена" : `+${money(item.price - lowest)} к минимальной`);
        }
        return element("td", { "data-col": item.id, "data-applicable": String(value !== notApplicable) }, content, delta);
      })
    );
  });
  return element("table", { class: "comparison-table", "aria-label": "Характеристики выбранных объектов" },
    element("thead", {}, heading),
    element("tbody", {}, ...facts)
  );
}

export function initComparison(root, data) {
  const result = root.querySelector("[data-comparison-result]");
  const count = root.querySelector("[data-selection-count]");
  const notice = root.querySelector("[data-comparison-missing]");
  count.tabIndex = -1;
  let current = "";

  function render() {
    const removed = keepAvailableComparisons(data.listings);
    if (removed) {
      notice.textContent = `Из сравнения исключены объекты, которых больше нет в каталоге: ${removed}.`;
      notice.hidden = false;
    }
    const items = comparisonIds().map(id => data.listings.get(id));
    const total = items.length;
    count.textContent = total >= 2 ? `Выбрано объектов: ${total} из ${comparisonLimit}.` : total === 1 ? "Выбран один объект. Добавьте ещё один для сравнения." : "Объекты пока не выбраны.";
    if (!total) {
      result.replaceChildren();
      return;
    }
    if (total === 1) {
      const [item] = items;
      result.replaceChildren(element("article", { class: "comparison-single tool-panel" }, photo(item.image, { loading: "eager" }),
        element("div", {},
          element("h2", {}, item.title),
          element("p", {}, Number.isFinite(item.price) ? money(item.price) : "Цена по запросу"),
          listingActions(item),
          element("button", { type: "button", class: "property-toggle", "data-comparison-remove": item.id }, "Убрать из сравнения"))));
      return;
    }
    if (!items.some(item => item.id === current)) current = items[0].id;
    const picker = element("select", {});
    items.forEach(item => picker.add(new Option(item.title, item.id)));
    picker.value = current;
    const table = comparisonTable(items, data);
    function showSelectedColumn() {
      current = picker.value;
      table.querySelectorAll("[data-col]").forEach(cell => {
        cell.classList.toggle("is-current", cell.dataset.col === current);
      });
      for (const row of table.tBodies[0].rows) {
        row.classList.toggle("is-inapplicable", Boolean(row.querySelector('[data-applicable="false"].is-current')));
      }
    }
    picker.addEventListener("change", showSelectedColumn);
    showSelectedColumn();
    result.replaceChildren(element("label", { class: "comparison-mobile-picker" }, "Объект на экране", picker), table);
  }

  result.addEventListener("click", event => {
    const button = event.target.closest("[data-comparison-remove]");
    if (!button) return;
    removeFromComparison(button.dataset.comparisonRemove);
    count.focus({ preventScroll: true });
  });
  onComparisonChange(render);
  render();
}
