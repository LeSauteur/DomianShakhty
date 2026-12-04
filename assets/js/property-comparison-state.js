import { comparisonLimit, comparisonPath, browserStorage, readStorage, uniqueIds, writeStorage } from "./property-tool-model.js";

const key = "domian_comparison";
const prefix = "#objects=";
const local = browserStorage("localStorage");
const session = browserStorage("sessionStorage");
const base = window.DOMIAN_SITE_CONFIG?.basePath || "";
const pagePath = `${base}/${comparisonPath}`;
const onComparisonPage = window.location.pathname === pagePath;
const incomingIds = onComparisonPage && window.location.hash.startsWith(prefix)
  ? uniqueIds(window.location.hash.slice(prefix.length).split(","), comparisonLimit)
  : [];
const fromFragment = incomingIds.length > 0;
const readIds = () => uniqueIds(readStorage(session, key, null) ?? readStorage(local, key, []), comparisonLimit);
let selected = fromFragment ? incomingIds : readIds();
let saved = !fromFragment;
const listeners = new Set();

export function comparisonIds() {
  return [...selected];
}

export function onComparisonChange(listener) {
  listeners.add(listener);
}

function syncControls(message = "") {
  const count = selected.length;
  document.querySelectorAll("[data-compare-toggle]").forEach(button => {
    const pressed = selected.includes(button.dataset.compareToggle);
    button.setAttribute("aria-pressed", String(pressed));
    button.textContent = pressed ? "В сравнении" : "Сравнить";
    button.hidden = false;
  });
  document.querySelectorAll("[data-comparison-link]").forEach(link => {
    link.href = `${pagePath}${!saved && count ? prefix + selected.join(",") : ""}`;
    const label = link.querySelector("[data-comparison-count]");
    if (label) label.textContent = `${count} из ${comparisonLimit}`;
  });
  const tray = document.querySelector("[data-comparison-tray]");
  if (tray) {
    tray.hidden = onComparisonPage || count === 0;
    tray.querySelector("[role=status]").textContent = message;
  }
}

export function refreshComparisonControls() {
  syncControls();
}

function save() {
  if (writeStorage(local, key, selected)) {
    try { session?.removeItem(key); } catch { /* Optional fallback. */ }
    saved = true;
  } else {
    saved = writeStorage(session, key, selected);
  }
  if (onComparisonPage && (window.location.hash.startsWith(prefix) || !saved)) {
    const url = new URL(window.location.href);
    url.hash = !saved && selected.length ? prefix + selected.join(",") : "";
    window.history.replaceState(window.history.state, "", url);
  }
}

export function removeFromComparison(id) {
  if (!selected.includes(id)) return;
  selected = selected.filter(value => value !== id);
  save();
  syncControls("Объект убран из сравнения.");
  listeners.forEach(listener => listener());
}

export function keepAvailableComparisons(ids) {
  const remaining = selected.filter(id => ids.has(id));
  if (remaining.length === selected.length) return 0;
  const removed = selected.length - remaining.length;
  selected = remaining;
  save();
  syncControls();
  return removed;
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-compare-toggle]");
  if (!button) return;
  const id = button.dataset.compareToggle;
  if (selected.includes(id)) {
    removeFromComparison(id);
    return;
  }
  if (selected.length >= comparisonLimit) {
    syncControls(`В сравнении уже ${comparisonLimit} объекта. Уберите один, чтобы добавить следующий.`);
    return;
  }
  selected = [...selected, id];
  save();
  syncControls("Объект добавлен в сравнение.");
  listeners.forEach(listener => listener());
});

if (fromFragment) save();
syncControls();

function refreshFromStorage() {
  if (!saved) return;
  const next = readIds();
  if (next.join(",") === selected.join(",")) return;
  selected = next;
  syncControls();
  listeners.forEach(listener => listener());
}

window.addEventListener("pageshow", refreshFromStorage);
window.addEventListener("storage", event => {
  if (event.key === key || event.key === null) refreshFromStorage();
});
