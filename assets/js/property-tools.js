import { readCollection, validId } from "./property-tool-model.js";
import { base } from "./property-tool-dom.js";
import { initBuilder } from "./property-collection-builder.js";
import { renderCollection } from "./property-collection-view.js";
import { initComparison } from "./property-comparison-view.js";

async function loadData(file) {
  const response = await fetch(`${base}/assets/data/${file}.json`, { cache: "no-cache" });
  if (!response.ok) throw new Error(`Catalogue request failed: ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("Catalogue response is invalid");
  return data;
}

export function startPropertyTool(root) {
  const mode = root.dataset.propertyTool;
  const status = root.querySelector("[data-tool-status]");
  const retry = root.querySelector("[data-tool-retry]");
  const fallback = root.querySelector("[data-tool-fallback]");
  const content = root.querySelector("[data-tool-content]");
  const nodes = mode === "collection" ? {
    title: root.querySelector("[data-collection-title]"),
    greeting: root.querySelector("[data-collection-greeting]"),
    agent: root.querySelector("[data-collection-agent]"),
    notice: root.querySelector("[data-collection-missing]"),
    grid: root.querySelector("[data-collection-list]")
  } : null;
  let generation = 0;

  async function load() {
    const request = ++generation;
    status.hidden = false;
    retry.hidden = true;
    fallback.hidden = true;
    content.hidden = true;
    if (nodes) {
      nodes.title.textContent = "Персональная подборка";
      nodes.greeting.hidden = true;
      nodes.agent.replaceChildren();
    }
    const collection = nodes ? readCollection(window.location.hash) : null;
    if (nodes && !collection) {
      status.textContent = "Не удалось открыть подборку. Скопируйте полную ссылку из сообщения или попросите агента отправить её снова.";
      fallback.hidden = false;
      return;
    }
    status.textContent = "Загружаем данные…";
    let data;
    try {
      const [listings, locations, team] = await Promise.all([
        loadData("listings"),
        loadData("locations"),
        mode === "comparison" ? [] : loadData("team")
      ]);
      data = {
        listings: new Map(listings.filter(item => item?.verified === true && item.demo !== true && item.isDemo !== true && validId(item.id)).map(item => [item.id, item])),
        locations: new Map(locations.map(item => [item.slug, item.name])),
        team: new Map(team.filter(item => item?.verified === true && validId(item.id)).map(item => [item.id, item]))
      };
    } catch {
      if (request !== generation) return;
      status.textContent = "Каталог сейчас недоступен. Проверьте соединение и повторите загрузку.";
      retry.hidden = false;
      fallback.hidden = false;
      return;
    }
    if (request !== generation) return;
    if (mode === "builder") initBuilder(root, data);
    else if (collection) renderCollection(root, nodes, collection, data);
    else initComparison(root, data);
    status.hidden = true;
    content.hidden = false;
  }

  retry.addEventListener("click", load);
  if (nodes) window.addEventListener("hashchange", load);
  return load();
}
