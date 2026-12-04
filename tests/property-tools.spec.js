import { test, expect } from "@playwright/test";
import { collectionUrl } from "../assets/js/property-tool-model.js";

test.describe.configure({ timeout: 60_000 });

const agentA = "olesya-grigoryan";
const agentB = "inessa-kovaleva";
const apartment = "shk-a02-budget-1k";
const newbuild = "shk-a13-aleksandrovskiy-park";
const studio = "shk-a01-studio-olymp";
const house = "shk-h01-renovation-house";
const plot = "shk-l01-snt-plot";
const listing = id => `listings/${id}.html`;
const toggle = (page, id) => page.locator(`[data-compare-toggle="${id}"]`).first();
const add = (page, id) => page.locator(`[data-builder-object="${id}"]`);
const card = (page, id) => page.locator(`[data-collection-id="${id}"]`);
const tray = page => page.getByRole("complementary", { name: "Выбранные объекты" });
const outsideView = page => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
const headingClearOfHeader = page => page.locator("main h1").evaluate(heading =>
  heading.getBoundingClientRect().top >= document.querySelector("[data-site-header]").getBoundingClientRect().bottom
);
const collectionIds = locator => locator.evaluateAll(cards => cards.map(item => item.dataset.collectionId));
const tools = page => page.locator("[data-profile-tools]");
const toolTrigger = page => tools(page).locator("summary");
const builderHref = agent => `collection-builder.html#agent=${agent}`;
const shareItem = page => tools(page).getByRole("link", { name: "Создать подборку объектов", exact: true });
const draftTitle = page => page.getByLabel("Заголовок", { exact: true });
const greetingField = page => page.getByLabel("Приветствие или комментарий");
const orderedIds = page => page.locator('[data-order-action="remove"]').evaluateAll(buttons => buttons.map(button => button.dataset.orderId));
const storageKey = id => `domian_collection_draft_v2:${id}`;

async function openBuilder(page, id) {
  await page.goto(`team/${id}.html`);
  await toolTrigger(page).click();
  await shareItem(page).click();
  await expect(page.locator("[data-builder-agent]")).toHaveAttribute("href", new RegExp(`/team/${id}\\.html$`, "u"));
}

test("an agent builds a draft and a mobile buyer opens, compares and reaches viewing", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      async writeText(value) { window.copiedSelection = value; }
    } });
  });
  const title = "Шахты & район №1 🏡";
  const greeting = "Здравствуйте!\nПроверьте варианты: <центр>, 2+ комнаты и 5% & #цена.";
  await openBuilder(page, agentA);
  const agentName = await page.locator("[data-builder-agent]").textContent();
  await expect(page.getByRole("combobox", { name: "Агент", exact: true })).toHaveCount(0);
  expect(await headingClearOfHeader(page)).toBe(true);
  await page.getByLabel("Мои объекты").check();
  await expect(add(page, apartment)).toHaveCount(0);
  await expect(add(page, "shk-a15-hbk-1k-37")).toBeVisible();
  await page.getByLabel("Мои объекты").uncheck();
  await page.getByRole("combobox", { name: "Тип недвижимости", exact: true }).selectOption("houses");
  await expect(add(page, apartment)).toHaveCount(0);
  await expect(add(page, house)).toBeVisible();
  await page.getByRole("combobox", { name: "Тип недвижимости", exact: true }).selectOption("");
  await page.getByRole("searchbox", { name: "Поиск" }).fill("машиносчётная");
  await expect(add(page, house)).toHaveCount(0);
  await add(page, apartment).press("Enter");
  await expect(add(page, apartment)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("searchbox", { name: "Поиск" }).clear();
  await add(page, house).click();
  await add(page, newbuild).click();
  await page.locator(`[data-order-action="remove"][data-order-id="${newbuild}"]`).click();
  await page.locator(`[data-order-action="up"][data-order-id="${house}"]`).press("Enter");
  await page.getByLabel("Заголовок", { exact: true }).fill("Старое название");
  await page.getByLabel("Заголовок", { exact: true }).fill(title);
  await page.getByLabel("Приветствие или комментарий").fill(greeting);
  await page.getByText("Предварительный просмотр", { exact: true }).click();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  expect(await collectionIds(page.locator("[data-builder-preview] [data-collection-id]"))).toEqual([house, apartment]);
  await page.reload();
  await expect(page.getByLabel("Заголовок", { exact: true })).toHaveValue(title);
  await expect(page.getByLabel("Приветствие или комментарий")).toHaveValue(greeting);
  const titleField = page.getByLabel("Заголовок", { exact: true });
  await titleField.fill("Я".repeat(81));
  await page.getByRole("button", { name: "Создать ссылку" }).click();
  await expect(page.locator("[data-builder-status]")).toContainText("Сократите заголовок до 80 символов");
  await expect(titleField).toHaveValue("Я".repeat(81));
  await titleField.fill(title);
  await page.getByRole("button", { name: "Создать ссылку" }).click();
  const url = await page.getByLabel("Ссылка для покупателя").inputValue();
  const telegram = new URL(await page.getByRole("link", { name: "Отправить в Telegram" }).getAttribute("href"));
  const max = new URL(await page.getByRole("link", { name: "Отправить в MAX" }).getAttribute("href"));
  expect(telegram.searchParams.get("url")).toEqual(url);
  const message = `Подборка «${title}»\nАгент: ${agentName}`;
  expect(telegram.searchParams.get("text")).toEqual(message);
  expect(max.pathname).toBe("/:share");
  expect(max.searchParams.get("text")).toEqual(`${message}\n${url}`);
  await page.getByRole("button", { name: "Скопировать ссылку" }).click();
  await expect(page.locator("[data-builder-status]")).toHaveText("Ссылка скопирована.");
  expect(await page.evaluate(() => window.copiedSelection)).toBe(url);

  const mobile = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  try {
    const buyer = await mobile.newPage();
    await buyer.goto(url);
    await expect(buyer.getByRole("heading", { name: title, exact: true })).toBeVisible();
    expect(await headingClearOfHeader(buyer)).toBe(true);
    await expect(buyer.locator('meta[property="og:title"]')).toHaveAttribute("content", "Подборка недвижимости | Домиан Шахты");
    await expect(buyer.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/assets\/images\/collection-preview\.jpg$/u);
    await expect(buyer.locator("[data-collection-greeting]")).toHaveText(greeting);
    await expect(buyer.locator("[data-collection-greeting] center")).toHaveCount(0);
    const portrait = buyer.locator("[data-collection-agent] img");
    await expect(portrait).toBeVisible();
    await expect.poll(() => portrait.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await expect(buyer.getByRole("link", { name: /Позвонить агенту/ })).toHaveAttribute("href", /^tel:/u);
    expect(await collectionIds(buyer.locator("[data-collection-list] [data-collection-id]"))).toEqual([house, apartment]);
    await toggle(buyer, house).click();
    await toggle(buyer, apartment).click();
    await buyer.locator("[data-tool-content] [data-comparison-link]").click();
    await expect(buyer).toHaveURL(/compare\.html$/u);
    await expect(buyer.getByRole("table")).toBeVisible();
    expect(await headingClearOfHeader(buyer)).toBe(true);
    const picker = buyer.getByRole("combobox", { name: "Объект на экране", exact: true });
    await expect(picker).toHaveValue(house);
    await picker.selectOption(apartment);
    expect(await outsideView(buyer)).toBe(false);
    const column = buyer.locator(`th[data-col="${apartment}"]`);
    await expect(column.getByRole("link", { name: "Подробнее" })).toHaveAttribute("href", new RegExp(`/${listing(apartment)}$`, "u"));
    await column.getByRole("link", { name: "Записаться на просмотр" }).click();
    await expect(buyer).toHaveURL(/shk-a02-budget-1k\.html#lead-form-section$/u);
    await expect(buyer.locator("#lead-form-section").getByRole("heading", { name: /Записаться на просмотр/ })).toBeVisible();
  } finally {
    await mobile.close();
  }
});

test("collection reads fresh inventory, handles missing and unverified IDs and retries a load", async ({ page, baseURL }) => {
  const ids = [apartment, house, plot, "no-longer-published", "not-verified"];
  const url = collectionUrl(new URL("collection.html", baseURL), { ids, agentId: "unknown-agent", title: "Актуальные варианты", greeting: "" });
  let first = true;
  await page.route(/\/assets\/data\/listings\.json$/u, async route => {
    if (first) {
      first = false;
      await route.fulfill({ status: 503 });
      return;
    }
    const response = await route.fetch();
    const inventory = await response.json();
    const items = inventory.map(item => item.id === apartment ? { ...item, price: 7171717, status: "reserved" }
      : item.id === house ? { ...item, status: "sold" } : item);
    items.push({ id: "not-verified", verified: false, title: "Закрытая карточка" });
    await route.fulfill({ json: items });
  });
  await page.goto(url);
  await expect(page.locator("[data-tool-status]")).toContainText("Каталог сейчас недоступен");
  await page.getByRole("button", { name: "Повторить загрузку" }).click();
  await expect(card(page, apartment)).toContainText("7 171 717 ₽");
  await expect(card(page, apartment)).toContainText("Забронирован");
  await expect(card(page, house)).toContainText("Продан");
  await expect(card(page, house).getByRole("link", { name: "Записаться на просмотр" })).toHaveCount(0);
  await expect(card(page, plot).getByRole("link", { name: "Записаться на просмотр" })).toBeVisible();
  await expect(page.locator("[data-collection-missing]")).toContainText("каталоге: 2");
  await expect(page.getByRole("link", { name: /Позвонить в офис/ })).toBeVisible();
  await expect(card(page, "not-verified")).toHaveCount(0);
  await page.goto(new URL("collection.html#s=%BLOCKED", baseURL).href);
  await expect(page.locator("[data-tool-status]")).toContainText("Не удалось открыть подборку.");
  await expect(page.getByRole("link", { name: "Перейти в каталог" })).toBeVisible();
});

test("catalogue and details share a four-object limit and comparison differentiates missing and non-applicable facts", async ({ page }) => {
  await page.goto("apartments.html");
  await toggle(page, apartment).click();
  await expect(tray(page).getByRole("link")).toContainText("1 из 4");
  await tray(page).getByRole("link").click();
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(page.locator("[data-selection-count]")).toContainText("Выбран один объект");
  await page.goto(listing(newbuild));
  await toggle(page, newbuild).click();
  await tray(page).getByRole("link").click();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.locator("[data-selection-count]")).toHaveText("Выбрано объектов: 2 из 4.");
  await page.goto(listing(plot));
  await toggle(page, plot).click();
  await tray(page).getByRole("link").click();
  await expect(page.locator("[data-selection-count]")).toHaveText("Выбрано объектов: 3 из 4.");
  const row = label => page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: label }) });
  await expect(row(/^Общая площадь/).locator(`[data-col="${newbuild}"]`)).toHaveText("Не указано");
  await expect(row(/^Общая площадь/).locator(`[data-col="${plot}"]`)).toHaveText("Не применимо");
  await expect(row(/^Цена Различается/).locator(`[data-col="${plot}"]`)).toContainText("Самая низкая цена");
  await expect(row(/^Этаж$/).locator(`[data-col="${apartment}"]`)).toHaveText("2");
  await expect(row(/^Район$/).locator(`[data-col="${apartment}"]`)).toHaveText("Машиносчётная");
  await page.goto(listing(house));
  await toggle(page, house).click();
  await page.goto(listing(studio));
  await toggle(page, studio).click();
  await expect(tray(page).getByRole("status")).toContainText("уже 4 объекта");
  await expect(toggle(page, studio)).toHaveAttribute("aria-pressed", "false");
  await tray(page).getByRole("link").click();
  await expect(page.getByRole("table").locator("thead [data-col]")).toHaveCount(4);
  expect(await outsideView(page)).toBe(false);
  await page.locator(`[data-comparison-remove="${apartment}"]`).click();
  await page.reload();
  await expect(page.getByRole("table").locator("thead [data-col]")).toHaveCount(3);
  await page.goto(listing(apartment));
  await expect(toggle(page, apartment)).toHaveAttribute("aria-pressed", "false");
});

test("comparison can open and survive reload with both browser storages blocked", async ({ page }) => {
  await page.addInitScript(() => {
    for (const key of ["localStorage", "sessionStorage"]) {
      Object.defineProperty(window, key, {
        configurable: true,
        get() { throw new DOMException("Storage blocked", "SecurityError"); }
      });
    }
  });
  await page.goto("apartments.html");
  await toggle(page, apartment).click();
  await toggle(page, studio).click();
  await tray(page).getByRole("link").click();
  await expect(page).toHaveURL(/compare\.html#objects=/u);
  await expect(page.getByRole("table")).toBeVisible();
  await page.reload();
  await expect(page.locator("[data-selection-count]")).toHaveText("Выбрано объектов: 2 из 4.");
  await page.locator(`[data-comparison-remove="${apartment}"]`).click();
  await expect(page).toHaveURL(new RegExp(`#objects=${studio}$`, "u"));
  await expect(page.locator("[data-selection-count]")).toContainText("Выбран один объект");
});

test("a draft stays usable when localStorage and clipboard writes fail", async ({ page }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage) throw new DOMException("Writes blocked", "QuotaExceededError");
      return setItem.call(this, key, value);
    };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      async writeText() { throw new DOMException("Clipboard blocked", "NotAllowedError"); }
    } });
  });
  await page.goto(builderHref(agentA));
  await add(page, apartment).click();
  await expect(page.locator("[data-draft-notice]")).toContainText("Браузер ограничил сохранение");
  await page.getByLabel("Заголовок", { exact: true }).fill("Один объект");
  await page.getByRole("button", { name: "Создать ссылку" }).click();
  await page.getByRole("button", { name: "Скопировать ссылку" }).click();
  await expect(page.getByLabel("Ссылка для покупателя")).toBeFocused();
  await expect(page.locator("[data-builder-status]")).toContainText("Скопируйте её вручную.");
  await page.goto("apartments.html");
  await toggle(page, apartment).click();
  await page.goto(listing(studio));
  await expect(tray(page).getByRole("link")).toContainText("1 из 4");
  await toggle(page, studio).click();
  await tray(page).getByRole("link").click();
  await expect(page).toHaveURL(/compare\.html$/u);
  await expect(page.getByRole("table")).toBeVisible();
});

test("profile tools open and close by keyboard, pointer, and selection", async ({ page }) => {
  await page.goto(`team/${agentA}.html`);
  const summary = toolTrigger(page);
  await expect(summary).toHaveAttribute("aria-label", "Инструменты агента");
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  await expect(shareItem(page)).toBeHidden();
  await summary.press("Enter");
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  await expect(shareItem(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(summary).toBeFocused();
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  await summary.press("ArrowDown");
  await expect(shareItem(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  await summary.click();
  await page.locator(".profile-summary h2").click();
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  await summary.click();
  // Observe the link's close handler without leaving this profile.
  await shareItem(page).evaluate(link => link.addEventListener("click", event => event.preventDefault(), { once: true }));
  await shareItem(page).click();
  await expect(summary).toHaveAttribute("aria-expanded", "false");

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("team/maria-voronina.html");
  await page.locator("[data-menu-toggle]").click();
  await page.locator(".nav-menu--mobile summary").first().click();
  await page.locator(".mobile-drawer__close").click();
  await toolTrigger(page).evaluate(trigger => {
    window.scrollBy(0, trigger.getBoundingClientRect().bottom - (window.innerHeight - 32));
  });
  await toolTrigger(page).click();
  await expect(shareItem(page)).toBeVisible();
  await expect.poll(() => page.locator("#profile-tools-panel").evaluate(panel => {
    const rect = panel.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= window.innerHeight;
  })).toBe(true);
  await page.keyboard.press("Escape");
  await expect(toolTrigger(page)).toHaveAttribute("aria-expanded", "false");
  await expect(toolTrigger(page)).toBeFocused();
  await toolTrigger(page).click();
  expect(await outsideView(page)).toBe(false);
  await shareItem(page).click();
  await expect(page.locator("[data-builder-agent]")).toHaveText("Мария Воронина");
  expect(await outsideView(page)).toBe(false);

  for (const route of ["./", "team/", listing(apartment)]) {
    await page.goto(route);
    await expect(tools(page)).toHaveCount(0);
    await expect(page.locator('a[href*="collection-builder.html"]')).toHaveCount(0);
  }
});

test("an unrecognized or missing agent cannot open the builder", async ({ page }) => {
  for (const url of ["collection-builder.html", "collection-builder.html#agent=../team", builderHref("unknown-agent")]) {
    await page.goto(url);
    await expect(page.locator("[data-tool-status]")).toHaveText("Чтобы создать подборку, откройте инструменты на странице своего профиля.");
    await expect(page.locator("[data-tool-content]")).toBeHidden();
    await expect(page.getByRole("link", { name: "Перейти к команде" })).toBeVisible();
  }
});

test("agents restore separate draft text, ordered objects and builder settings on one browser", async ({ page }) => {
  await openBuilder(page, agentA);
  await draftTitle(page).fill("Черновик первого агента");
  await greetingField(page).fill("Приветствие первого агента");
  await add(page, apartment).click();
  await add(page, house).click();
  await page.locator(`[data-order-action="up"][data-order-id="${house}"]`).click();
  const search = page.getByRole("searchbox", { name: "Поиск" });
  const category = page.getByRole("combobox", { name: "Тип недвижимости" });
  const mine = page.getByLabel("Мои объекты");
  const preview = page.locator(".builder-preview");
  await search.fill("ХБК");
  await category.selectOption("apartments");
  await mine.check();
  await preview.locator("summary").click();
  await expect(preview).toHaveAttribute("open", "");

  await openBuilder(page, agentB);
  await expect(draftTitle(page)).toHaveValue("");
  await expect(greetingField(page)).toHaveValue("");
  expect(await orderedIds(page)).toEqual([]);
  await expect(search).toHaveValue("");
  await expect(category).toHaveValue("");
  await expect(mine).not.toBeChecked();
  await expect(preview).not.toHaveAttribute("open");
  await draftTitle(page).fill("Черновик второго агента");
  await greetingField(page).fill("Приветствие второго агента");
  await add(page, plot).click();
  await add(page, studio).click();
  await search.fill("Коммунар");
  await category.selectOption("lands");

  await openBuilder(page, agentA);
  await expect(draftTitle(page)).toHaveValue("Черновик первого агента");
  await expect(greetingField(page)).toHaveValue("Приветствие первого агента");
  expect(await orderedIds(page)).toEqual([house, apartment]);
  await expect(search).toHaveValue("ХБК");
  await expect(category).toHaveValue("apartments");
  await expect(mine).toBeChecked();
  await expect(preview).toHaveAttribute("open", "");

  await openBuilder(page, agentB);
  await expect(draftTitle(page)).toHaveValue("Черновик второго агента");
  await expect(greetingField(page)).toHaveValue("Приветствие второго агента");
  expect(await orderedIds(page)).toEqual([plot, studio]);
  await expect(search).toHaveValue("Коммунар");
  await expect(category).toHaveValue("lands");
  await expect(mine).not.toBeChecked();
  await expect(preview).not.toHaveAttribute("open");
});

test("legacy drafts migrate only to their saved agent and preserve existing drafts", async ({ page }) => {
  const legacyKey = "domian_collection_draft";
  const legacy = { agentId: agentA, ids: [house, apartment], title: "Старый заголовок", greeting: "Старое приветствие" };
  await page.goto("team/");
  await page.evaluate(({ legacyKey, legacy }) => localStorage.setItem(legacyKey, JSON.stringify(legacy)), { legacyKey, legacy });

  await openBuilder(page, agentB);
  await expect(draftTitle(page)).toHaveValue("");
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey(agentB))).toBe(null);
  await openBuilder(page, agentA);
  await expect(draftTitle(page)).toHaveValue(legacy.title);
  await expect(greetingField(page)).toHaveValue(legacy.greeting);
  expect(await orderedIds(page)).toEqual(legacy.ids);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey(agentA))).toEqual(legacy);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), legacyKey)).toEqual(legacy);

  await draftTitle(page).fill("Обновлённый черновик");
  await page.reload();
  await expect(draftTitle(page)).toHaveValue("Обновлённый черновик");

  const ambiguous = { ...legacy, agentId: undefined };
  await page.evaluate(({ legacyKey, ambiguous }) => localStorage.setItem(legacyKey, JSON.stringify(ambiguous)), { legacyKey, ambiguous });
  await openBuilder(page, agentB);
  await expect(draftTitle(page)).toHaveValue("");
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey(agentB))).toBe(null);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), legacyKey)).toEqual({ ids: legacy.ids, title: legacy.title, greeting: legacy.greeting });
});
