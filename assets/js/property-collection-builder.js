import { browserStorage, collectionLimit, collectionUrl, greetingLimit, readStorage, titleLimit, uniqueIds, writeStorage } from "./property-tool-model.js";
import { messengerShareLinks } from "./share-links.js";
import { base, element, money, photo, territory } from "./property-tool-dom.js";
import { renderCollection } from "./property-collection-view.js";

const legacyDraftKey = "domian_collection_draft";

function readAgentDraft(storage, key, agentId) {
  const draft = readStorage(storage, key, null);
  if (draft) return draft.agentId === agentId ? draft : {};
  const legacy = readStorage(storage, legacyDraftKey, null);
  if (legacy?.agentId !== agentId || !Array.isArray(legacy.ids)
    || typeof legacy.title !== "string" || typeof legacy.greeting !== "string") return {};
  const migrated = { agentId, ids: legacy.ids, title: legacy.title, greeting: legacy.greeting };
  writeStorage(storage, key, migrated);
  return migrated;
}

const searchable = text => String(text || "").toLocaleLowerCase("ru-RU").replaceAll("ё", "е");

export function initBuilder(root, data, agent) {
  const builderFilters = root.querySelector("[data-builder-filters]");
  const fields = root.querySelector("[data-builder-fields]");
  const catalog = root.querySelector("[data-builder-results]");
  const order = root.querySelector("[data-builder-order]");
  const status = root.querySelector("[data-builder-status]");
  const notice = root.querySelector("[data-draft-notice]");
  const count = root.querySelector("[data-result-count]");
  const share = root.querySelector("[data-builder-share]");
  const shareInput = root.querySelector("[data-share-url]");
  const local = browserStorage("localStorage");
  const draftKey = `domian_collection_draft_v2:${agent.id}`;
  const draft = readAgentDraft(local, draftKey, agent.id);
  const draftIds = uniqueIds(draft.ids, collectionLimit);
  let selected = draftIds.filter(id => data.listings.has(id));
  const available = [...data.listings.values()].filter(item => item.status === "available");
  const preview = root.querySelector("[data-builder-preview]");
  const previewPanel = preview.closest("details");
  const previewNodes = {
    title: element("h3"),
    greeting: element("p", { class: "collection-greeting" }),
    agent: element("div"),
    notice: element("p", { class: "tool-notice" }),
    grid: element("div", { class: "collection-grid" })
  };
  preview.append(...Object.values(previewNodes));
  const profileLink = root.querySelector("[data-builder-agent]");
  profileLink.textContent = agent.name;
  profileLink.href = `${base}/team/${agent.slug || agent.id}.html`;
  fields.elements.title.value = typeof draft.title === "string" ? draft.title : "";
  fields.elements.greeting.value = typeof draft.greeting === "string" ? draft.greeting : "";

  const categories = new Set(available.map(item => item.propertyFacts?.category));
  for (const option of [...builderFilters.elements.category.options]) {
    if (option.value && !categories.has(option.value)) option.remove();
  }
  const { query, category, mine } = builderFilters.elements;
  query.value = typeof draft.filters?.query === "string" ? draft.filters.query : "";
  category.value = categories.has(draft.filters?.category) ? draft.filters.category : "";
  mine.checked = draft.filters?.mine === true;
  previewPanel.open = draft.previewOpen === true;

  const removed = draftIds.length - selected.length;
  if (removed) {
    notice.textContent = `В черновике больше недоступно объектов: ${removed}. Они исключены из подборки.`;
    notice.hidden = false;
  }

  const getCollection = () => ({
    agentId: agent.id,
    ids: selected,
    title: fields.elements.title.value,
    greeting: fields.elements.greeting.value
  });

  function updatePreview() {
    if (previewPanel.open) renderCollection(root, previewNodes, getCollection(), data, { preview: true });
  }

  function saveDraft() {
    const draft = {
      ...getCollection(),
      filters: { query: query.value, category: category.value, mine: mine.checked },
      previewOpen: previewPanel.open
    };
    if (!writeStorage(local, draftKey, draft) && notice.hidden) {
      notice.textContent = "Браузер ограничил сохранение. Черновик будет доступен до обновления или закрытия страницы.";
      notice.hidden = false;
    }
  }

  function collectionChanged() {
    share.hidden = true;
    saveDraft();
  }

  function syncCatalogButtons() {
    for (const button of catalog.querySelectorAll("[data-builder-object]")) {
      const included = selected.includes(button.dataset.builderObject);
      button.textContent = included ? "Добавлен" : "Добавить";
      button.setAttribute("aria-pressed", String(included));
      const title = data.listings.get(button.dataset.builderObject).title;
      button.setAttribute("aria-label", `${included ? "Добавлен" : "Добавить"}: ${title}`);
    }
  }

  function renderCatalog() {
    const search = searchable(query.value).trim().split(/\s+/u).filter(Boolean);
    const matches = available.filter(item => {
      if (category.value && item.propertyFacts?.category !== category.value) return false;
      if (mine.checked && item.agentId !== agent.id) return false;
      const text = searchable([item.title, item.address, item.propertyFacts?.district, territory(item, data.locations), item.id].join(" "));
      return search.every(term => text.includes(term));
    });
    catalog.replaceChildren(...matches.map(item => element("li", {},
      photo(item.image, { sizes: "88px" }),
      element("div", {}, element("strong", {}, item.title), element("small", {}, item.address || territory(item, data.locations)),
        element("span", {}, Number.isFinite(item.price) ? money(item.price) : "Цена по запросу")),
      element("button", { class: "property-toggle", type: "button", "data-builder-object": item.id })
    )));
    count.textContent = matches.length ? `Найдено: ${matches.length}` : "По этим условиям объектов нет.";
    syncCatalogButtons();
  }

  function renderOrder() {
    order.replaceChildren(...selected.map((id, index) => {
      const item = data.listings.get(id);
      const action = (name, label) => element("button", {
        type: "button",
        "data-order-action": name,
        "data-order-id": id,
        "aria-label": `${label}: ${item.title}`
      }, { up: "↑", down: "↓", remove: "×" }[name]);
      const up = action("up", "Выше");
      const down = action("down", "Ниже");
      up.disabled = index === 0;
      down.disabled = index === selected.length - 1;
      return element("li", {},
        element("span", {}, item.title),
        element("div", { class: "builder-order__actions" }, up, down, action("remove", "Убрать"))
      );
    }));
  }

  function updateSelection(message) {
    status.textContent = `${message} Выбрано: ${selected.length} из ${collectionLimit}.`.trim();
    syncCatalogButtons();
    renderOrder();
    updatePreview();
  }

  catalog.addEventListener("click", event => {
    const button = event.target.closest("[data-builder-object]");
    if (!button) return;
    const id = button.dataset.builderObject;
    if (selected.includes(id)) {
      selected = selected.filter(value => value !== id);
      updateSelection("Объект убран.");
    } else if (selected.length < collectionLimit) {
      selected = [...selected, id];
      updateSelection("Объект добавлен.");
    } else {
      status.textContent = `В подборке может быть до ${collectionLimit} объектов. Уберите один, чтобы добавить следующий.`;
      return;
    }
    collectionChanged();
  });

  order.addEventListener("click", event => {
    const button = event.target.closest("[data-order-action]");
    if (!button) return;
    const id = button.dataset.orderId;
    const action = button.dataset.orderAction;
    const index = selected.indexOf(id);
    let focusId = id;
    if (action === "remove") {
      selected.splice(index, 1);
      focusId = selected[index] || selected[index - 1];
    } else {
      const to = index + (action === "up" ? -1 : 1);
      [selected[index], selected[to]] = [selected[to], selected[index]];
    }
    updateSelection(action === "remove" ? "Объект убран." : "Порядок обновлён.");
    const keys = [...order.querySelectorAll("button:not(:disabled)")].filter(node => node.dataset.orderId === focusId);
    (keys.find(node => node.dataset.orderAction === action) || keys[0] || builderFilters.elements.query).focus();
    collectionChanged();
  });

  builderFilters.addEventListener("submit", event => event.preventDefault());
  builderFilters.addEventListener("input", () => { renderCatalog(); saveDraft(); });
  fields.addEventListener("input", () => {
    status.textContent = `Выбрано: ${selected.length} из ${collectionLimit}.`;
    updatePreview();
    collectionChanged();
  });
  previewPanel.addEventListener("toggle", () => { updatePreview(); saveDraft(); });

  function createLink() {
    share.hidden = true;
    const collection = getCollection();
    if (!collection.title.trim() || !collection.ids.length) {
      status.textContent = "Выберите хотя бы один объект и укажите заголовок.";
      if (!collection.title.trim()) fields.elements.title.focus();
      else builderFilters.elements.query.focus();
      return;
    }
    if (collection.title.length > titleLimit || collection.greeting.length > greetingLimit) {
      status.textContent = `Сократите заголовок до ${titleLimit} символов, а приветствие до ${greetingLimit}.`;
      (collection.title.length > titleLimit ? fields.elements.title : fields.elements.greeting).focus();
      return;
    }
    let url;
    let links;
    try {
      url = collectionUrl(new URL(root.dataset.collectionPath, window.location.origin), collection);
      const message = `Подборка «${collection.title}»\nАгент: ${agent.name}`;
      links = messengerShareLinks(url, message, "\n");
      if (Object.values(links).some(link => link.length > 2048)) throw new RangeError("Messenger URL is too long");
    } catch (error) {
      status.textContent = error instanceof RangeError
        ? "Ссылка слишком длинная. Сократите заголовок или приветствие либо уберите несколько объектов."
        : "Проверьте заголовок, приветствие и состав подборки.";
      return;
    }
    shareInput.value = url;
    root.querySelector("[data-open-collection]").href = url;
    root.querySelector("[data-share-max]").href = links.max;
    root.querySelector("[data-share-telegram]").href = links.telegram;
    share.hidden = false;
    status.textContent = "Ссылка готова.";
  }

  fields.addEventListener("submit", event => { event.preventDefault(); createLink(); });
  root.querySelector("[data-create-link]").addEventListener("click", createLink);
  root.querySelector("[data-copy-collection]").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(shareInput.value);
      status.textContent = "Ссылка скопирована.";
    } catch {
      shareInput.focus();
      shareInput.select();
      status.textContent = "Ссылка выделена. Скопируйте её вручную.";
    }
  });

  renderCatalog();
  updateSelection("");
}
