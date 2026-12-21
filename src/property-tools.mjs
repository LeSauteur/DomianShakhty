import { SEARCH_CATEGORIES } from "./listing-search.mjs";
import { collectionBuilderPath, collectionPath, comparisonLimit, comparisonPath, collectionLimit, titleLimit, greetingLimit } from "../assets/js/property-tool-model.js";

export function compareToggle(id) {
  return `<button class="property-toggle" type="button" data-compare-toggle="${id}" aria-pressed="false" hidden>Сравнить</button>`;
}

export function comparisonLink(ctx, className = "text-link") {
  return `<a class="${className}" data-comparison-link href="${ctx.href(comparisonPath)}">Сравнение <span data-comparison-count>0 из ${comparisonLimit}</span></a>`;
}

export function comparisonTray(ctx) {
  return `<aside class="comparison-tray" data-comparison-tray hidden aria-label="Выбранные объекты">${comparisonLink(ctx, "button button--primary")}<p role="status"></p></aside>`;
}

export function profileToolsMenu(ctx, agentId) {
  const path = `${collectionBuilderPath}#agent=${agentId}`;
  return `<details class="nav-menu profile-tools" data-nav-menu data-profile-tools>
    <summary aria-label="Инструменты агента" aria-expanded="false" aria-controls="profile-tools-panel"><span aria-hidden="true">···</span></summary>
    <div class="nav-menu__panel" id="profile-tools-panel">
      <strong>Инструменты</strong>
      <a href="${ctx.href(path)}" data-profile-tool-link>Создать подборку объектов</a>
    </div>
  </details>`;
}

const builderBody = () => `
  <header class="property-heading"><h1>Создать подборку</h1><p>Выберите до ${collectionLimit} объектов, добавьте приветствие и отправьте покупателю одну ссылку.</p></header>
  <div class="builder-layout" data-tool-content hidden>
    <div class="builder-catalog tool-panel">
      <h2>Каталог объектов</h2>
      <form class="builder-filters" data-builder-filters role="search" autocomplete="off">
        <label>Поиск<input type="search" name="query" placeholder="Название, район или адрес"></label>
        <label>Тип недвижимости<select name="category"><option value="">${SEARCH_CATEGORIES.all}</option>${Object.entries(SEARCH_CATEGORIES).filter(([value]) => value !== "all").map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}</select></label>
        <label class="builder-check"><input type="checkbox" name="mine"> Мои объекты</label>
      </form>
      <p data-result-count role="status"></p>
      <ul class="builder-results" data-builder-results></ul>
    </div>
    <section class="builder-selection tool-panel" aria-labelledby="builder-selection-heading">
      <h2 id="builder-selection-heading">Ваша подборка</h2>
      <p class="builder-agent">Агент подборки <a class="text-link" data-builder-agent></a></p>
      <form class="builder-fields" data-builder-fields autocomplete="off">
        <label>Заголовок<input name="title" aria-describedby="builder-text-limits" required placeholder="Квартиры рядом с центром"></label>
        <label>Приветствие или комментарий<textarea name="greeting" rows="3" aria-describedby="builder-text-limits" placeholder="Расскажите, почему выбрали эти варианты"></textarea></label>
      </form>
      <p class="tool-note" id="builder-text-limits">До ${titleLimit} символов в заголовке и до ${greetingLimit} в приветствии.</p>
      <p class="tool-note">Ссылку сможет открыть любой, у кого она есть. Не добавляйте персональные данные покупателей.</p>
      <p data-draft-notice class="tool-note" hidden></p>
      <p data-builder-status role="status" class="tool-note"></p>
      <ol class="builder-order" data-builder-order></ol>
      <details class="builder-preview">
        <summary>Предварительный просмотр</summary>
        <div data-builder-preview></div>
      </details>
      <button class="button button--primary" type="button" data-create-link>Создать ссылку</button>
      <div class="builder-share" data-builder-share hidden>
        <label>Ссылка для покупателя<input type="url" readonly data-share-url></label>
        <div class="tool-actions listing-share">
          <button class="button button--ghost" type="button" data-copy-collection>Скопировать ссылку</button>
          <a class="button button--ghost" data-share-max target="_blank" rel="noopener noreferrer">Отправить в MAX</a>
          <a class="button button--ghost" data-share-telegram target="_blank" rel="noopener noreferrer">Отправить в Telegram</a>
        </div>
        <a class="text-link" data-open-collection target="_blank" rel="noopener noreferrer">Открыть готовую подборку</a>
      </div>
    </section>
  </div>`;

const collectionBody = ctx => `
  <header class="property-heading collection-heading"><h1 data-collection-title>Персональная подборка</h1>
    <p data-collection-greeting hidden></p><div data-collection-agent></div>
  </header>
  <div data-tool-content hidden>
    <div class="tool-toolbar">
      <div><h2>Объекты в подборке</h2><p>Выберите от 2 до ${comparisonLimit} вариантов для сравнения.</p></div>
      ${comparisonLink(ctx, "button button--ghost")}
    </div>
    <p data-collection-missing class="tool-notice" hidden></p>
    <div class="collection-grid" data-collection-list></div>
  </div>`;

const comparisonBody = ctx => `
  <header class="property-heading"><h1>Сравнение объектов</h1><p>Выберите от 2 до ${comparisonLimit} объектов из каталога, с их страниц или из подборки агента.</p>
  <div class="tool-actions">
    <a class="button button--ghost" href="${ctx.href("apartments.html")}">Квартиры</a>
    <a class="button button--ghost" href="${ctx.href("houses.html")}">Дома</a>
    <a class="button button--ghost" href="${ctx.href("lands.html")}">Участки</a>
    <a class="button button--ghost" href="${ctx.href("commercial.html")}">Коммерция</a>
  </div></header>
  <div data-tool-content hidden>
    <p class="tool-notice" data-comparison-missing hidden></p>
    <p data-selection-count role="status"></p>
    <div data-comparison-result></div>
  </div>`;

export const collectionPreview = {
  source: "assets/images/editorial/hero-modern-city-living-1200.webp",
  path: "assets/images/collection-preview.jpg",
  width: 1200,
  height: 630
};

export const propertyToolPages = [
  { path: collectionBuilderPath, tool: "builder", noindex: true, title: "Создать подборку недвижимости · Домиан Шахты", description: "Конструктор для агентов Домиан в Шахтах. Выберите объекты, добавьте приветствие и поделитесь подборкой с покупателем.", body: builderBody },
  {
    path: collectionPath,
    tool: "collection", noindex: true,
    title: "Подборка недвижимости | Домиан Шахты",
    description: "Посмотрите объекты, выбранные агентом Домиан в Шахтах. Сравните фотографии, цены и характеристики и договоритесь о просмотре.",
    ogImage: collectionPreview.path,
    ogWidth: collectionPreview.width,
    ogHeight: collectionPreview.height,
    ogAlt: "Иллюстрация к подборке недвижимости. Двор жилого дома.",
    body: collectionBody
  },
  { path: comparisonPath, tool: "comparison", noindex: true, title: "Сравнение объектов недвижимости · Домиан Шахты", description: "Сравните цены, площади и характеристики нескольких объектов из каталога Домиан в Шахтах, чтобы выбрать вариант для просмотра.", body: comparisonBody }
];

export function propertyToolBody(ctx, page) {
  const builder = page.tool === "builder";
  const fallbackPath = ctx.href(builder ? "team/index.html" : "apartments.html");
  const fallbackLabel = builder ? "Перейти к команде" : "Перейти в каталог";
  return `<section class="section property-tool" data-property-tool="${page.tool}" data-collection-path="${ctx.href(collectionPath)}" data-office-phone="${ctx.site.phoneHref}" data-office-phone-label="${ctx.site.phone}">
    <div class="container">${page.body(ctx)}
      <p data-tool-status role="status" class="tool-notice">Загружаем данные…</p>
      <div class="tool-actions"><button type="button" class="button button--ghost" data-tool-retry hidden>Повторить загрузку</button><a class="text-link" data-tool-fallback href="${fallbackPath}" hidden>${fallbackLabel}</a></div>
      <noscript><style>[data-tool-status]{display:none}</style><p>Для этого инструмента включите JavaScript. <a href="${fallbackPath}">${fallbackLabel}</a></p></noscript>
    </div></section>`;
}
