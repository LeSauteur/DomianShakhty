import { entry, movePanel, budgetSummary, priceSummary } from "./move.mjs";
import { renderRegionalNewbuilds, renderRegionalNewbuild, renderDevelopers, renderRegionalCard } from './regional-newbuilds.mjs';
import { activeNewbuilds, isPublishedNewbuild } from './newbuilds.mjs';
import { comparisonPath } from "../assets/js/property-tool-model.js";
import { compareToggle, comparisonTray, profileToolsMenu, propertyToolBody } from "./property-tools.mjs";
import { formConsent, legalDocument, legalLinks, legalPages } from "./legal.mjs";
import { listingAgent, listingContact, phoneControl } from './listing-contact.mjs';
import { promoPage } from './promo-page.mjs';
import { promoPath } from './promo.mjs';
import { catalogScenarios, scenarioTiles } from "./catalog-extras.mjs";
import { ACTIVE_LABEL, listingFacts } from './listing-publication.mjs';
import { listingNumbers, listingQuestions, districtLink, listingCalculator, listingShare, viewingForm } from "./listing-pump.mjs";
import { guideOffers } from "./guide-offers.mjs";
import { cityInventory, newestListings, similarListings } from "./catalog-pump.mjs";
import { homeBuyerPaths, homeNewest, homeSpecials, homeQuickSearch, homeServices, homeProcess, homeRules, homeFaq, homePending } from "./home-pump.mjs";
import { quickKeys, scenarioKeys, districtFor, QUICK_FILTERS, SCENARIOS } from "./catalog-pump.mjs";
import { catalogDistricts } from "./map-geography.mjs";
import { publicCopy } from "./public-copy.mjs";
import { renderDistrictMap } from "./district-map.mjs";
import { contentFaq, localComplexesSection, listingSelection } from "./local-content.mjs";
import { editorialSection, officeLinksSection, pricingSection, builtExamplesSection, builtExampleBody, constructionBuilderBody } from "./editorial.mjs";
import {
  NEARBY_AUTO_THRESHOLD,
  SEARCH_CATEGORIES,
  categoryForListing,

  searchLocationInventory
} from "./listing-search.mjs";

const catalogPlaces = ctx => ({
  razdorskaya: "Раздорской", internatsionalny: "Интернациональном", melikhovskaya: "Мелиховской", atyukhta: "Атюхте",
  ...Object.fromEntries(ctx.locations.map(l => [l.slug, l.namePrepositional]))
});
const catalogLocationName = (ctx, slug) => ctx.locations.find(location => location.slug === slug)?.name || ({razdorskaya: 'Раздорская', internatsionalny: 'Интернациональный', melikhovskaya: 'Мелиховская', unspecified: 'Местоположение уточняется', atyukhta: 'Атюхта'})[slug] || slug;

const esc = (value = "") => publicCopy(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

const shortDescription = value => value?.length > 210 ? `${value.slice(0, 207).replace(/\s+\S*$/u, "")}…` : value;

const formatDate = (value) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(new Date(`${value}T12:00:00Z`));
const formatPrice = (value) => `${new Intl.NumberFormat("ru-RU").format(Number(value))} ₽`;

const primaryNavigation = [
  { key: "apartments", label: "Квартиры", children: [
    ["Все квартиры", "apartments.html", "apartments"],
    ["Вторичные квартиры", "secondary-apartments.html", "secondary-apartments"],
    ["Квартиры в новостройках", "newbuilds.html", "newbuilds"]
  ] },
  { key: "houses", label: "Дома", children: [
    ["Все дома", "houses.html", "houses"],
    ["Вторичные дома", "secondary-houses.html", "secondary-houses"],
    ["Строительство под ключ", "construction.html", "construction"],
    ["Дома от застройщиков", "builder-houses.html", "builder-houses"]
  ] },
  { key: "lands", label: "Участки", href: "lands.html" },
  { key: "newbuilds", label: "Новостройки", href: "newbuilds.html" },
  { key: "commercial", label: "Коммерция", href: "commercial.html" },
  { key: "garages-parking", label: "Гаражи и парковка", href: "garages-parking.html" },
  { key: "services", label: "Услуги", children: [
    ["Продажа недвижимости", "sell.html", "sell"],
    ["Предварительная оценка", "valuation.html", "valuation"],
    ["Кадастровые работы", "kadastrovye-raboty.html", "kadastrovye-raboty"],
    ["Услуги и стоимость", "services.html", "services"],
    ["Помощь с ипотекой", "mortgage.html", "mortgage"],
    ["Подбор недвижимости", "index.html#request", "request"],
    ["Сравнение объектов", comparisonPath, "comparison"]
  ] }
];

function utilityNavigation(ctx) {
  return [
    { key: "locations", label: "Города и районы", children: [
      ...ctx.locations.map((location) => [location.name, `locations/${location.slug}.html`, location.slug]),
      ["Все территории", "locations/index.html", "locations"]
    ] },
    { key: "guides", label: "Полезные статьи", href: "guides/index.html" },
    ...(ctx.rentalDraft?.publish === true && ctx.rentalDraft.officeRents === true ? [{ key: "arenda-kvartir-shakhty", label: "Аренда квартир", href: ctx.rentalDraft.page.path }] : []),
    { key: "company", label: "О компании", children: [
      ["Команда", "team/index.html", "team"],
      ...ctx.team.filter(person => person.verified === true).map(person => [person.shortName || person.name, `team/${person.slug || person.id}.html`, person.id]),
      ["Контакты офиса", "contacts.html", "contacts"],
      ["Реквизиты", "details.html", "details"]
    ] },
    { key: "contacts", label: "Контакты", href: "contacts.html" }
  ];
}

const socialChannels = [
  ["telegram", "Telegram", "telegram_click"],
  ["max", "MAX", "max_click"]
];

export function createContext(site, data) {
  const cleanBase = new URL(site.productionOrigin).pathname.replace(/\/$/u, "");

  function href(value = "") {
    if (/^(?:https?:|mailto:|tel:)/iu.test(value)) return value;
    if (value.startsWith("#")) return value;
    const [pathname, hash = ""] = value.replace(/^\/+/, "").split("#");
    let target;
    if (!pathname || pathname === "index.html") target = `${cleanBase}/`;
    else if (pathname.endsWith("/index.html")) target = `${cleanBase}/${pathname.slice(0, -"index.html".length)}`;
    else target = `${cleanBase}/${pathname}`;
    return hash ? `${target}#${hash}` : target;
  }

  function absolute(pathname = "") {
    return new URL(href(pathname).slice(cleanBase.length).replace(/^\/+/, ""), `${site.productionOrigin}/`).href;
  }

  return { site, ...data, href, absolute, base: cleanBase };
}

function brand(ctx) {
  return `<a class="brand" href="${ctx.href("")}">
    <img class="brand__mark" src="${ctx.href("assets/brand/domian-d.svg")}" width="34" height="36" alt="Домиан">
    <span class="brand__copy"><strong>Домиан</strong><small>Шахты · Маяковского 18А</small></span>
  </a>`;
}

function socialLinks(ctx, className = "social-links") {
  const links = socialChannels
    .filter(([key]) => ctx.site.socials?.[key])
    .map(([key, label, event]) => `<a href="${esc(ctx.site.socials[key])}" target="_blank" rel="noopener noreferrer" data-analytics="${event}"><span>${label}</span><span aria-hidden="true">↗</span></a>`)
    .join("");
  return links ? `<div class="${className}" aria-label="Каналы связи">${links}</div>` : "";
}

function personPicture(ctx, person, sizes, { priority = false } = {}) {
  const image = person?.image;
  if (!image) return `<span class="person-initials" aria-hidden="true">${esc(person?.initials || "")}</span>`;
  const srcset = (image.srcset || []).map((source) => `${ctx.href(source.src)} ${source.width}w`).join(", ");
  return `<picture>${srcset ? `<source type="image/webp" srcset="${srcset}" sizes="${esc(sizes)}">` : ""}<img src="${ctx.href(image.fallback)}" width="${image.width}" height="${image.height}" alt="${esc(image.alt)}"${image.position ? ` style="object-position: ${esc(image.position)}"` : ""} loading="${priority ? "eager" : "lazy"}" decoding="async"${priority ? ' fetchpriority="high"' : ""}></picture>`;
}

function personPortrait(ctx, person, modifier = "") {
  if (!person?.image) return "";
  return `<figure class="owner-portrait${modifier ? ` owner-portrait--${modifier}` : ""}">
    ${personPicture(ctx, person, modifier === "compact" ? "(max-width: 700px) 44vw, 220px" : "(max-width: 760px) calc(100vw - 48px), 520px")}
    <figcaption><span>${esc(person.name)}</span><small>${esc(person.role)}</small></figcaption>
  </figure>`;
}

function ownerPortrait(ctx, modifier = "") {
  return personPortrait(ctx, ctx.team.find((item) => item.id === "maria-voronina"), modifier);
}

const editorialImages = {
  "main-hero": { widths: [720, 1200], width: 1200, height: 900, mobile: { src: "main-hero-mobile-600.webp", width: 600, height: 750 } },
  "apartments-editorial": { widths: [640, 960], width: 960, height: 720 },
  "modern-house": { widths: [640, 960], width: 960, height: 720 },
  "land-plots": { widths: [640, 960], width: 960, height: 720 },
  "new-buildings": { widths: [640, 960], width: 960, height: 720 },
  "secondary-apartment": { widths: [640, 960], width: 960, height: 720 },
  "commercial-space": { widths: [640, 960], width: 960, height: 720 },
  "family-house": { widths: [640, 960], width: 960, height: 720 },
  "mortgage-housing": { widths: [720, 1200], width: 1200, height: 675 },
  "sale-interior": { widths: [720, 1200], width: 1200, height: 675 },
  "real-land-plot": { widths: [720, 1200], width: 1200, height: 675 },
  "neighborhood": { widths: [720, 1200], width: 1200, height: 675 },
  "sell-property-cta": { widths: [960, 1440], width: 1440, height: 617 },
  "house-dark-cta": { widths: [960, 1440], width: 1440, height: 617 },
  "architecture-detail": { widths: [480, 800], width: 800, height: 800 },
  "house-yard": { widths: [640, 960], width: 960, height: 720 },
  "suburban-house": { widths: [640, 960], width: 960, height: 720 },
  "secondary-apartment-interior": { widths: [640, 960, 1440], width: 1440, height: 1080 },
  "modern-apartment-house": { widths: [640, 960], width: 960, height: 720 },
  "premium-living": { widths: [640, 960], width: 960, height: 720 },
  "keys-handover": { widths: [640, 960], width: 960, height: 720 },
  "client-meeting": { widths: [640, 960], width: 960, height: 720 },
  "newbuild-green": { widths: [640, 960], width: 960, height: 720 },
  "hero-modern-city-living": { widths: [720, 1200], width: 1200, height: 900, mobile: { src: "hero-modern-city-living-mobile-600.webp", width: 600, height: 750 } },
  "category-apartments": { widths: [640, 960], width: 960, height: 720 },
  "category-houses": { widths: [640, 960], width: 960, height: 720 },
  "category-new-buildings": { widths: [640, 960], width: 960, height: 720 },
  "category-land": { widths: [640, 960], width: 960, height: 720 },
  "category-commercial": { widths: [640, 960], width: 960, height: 720 },
  "category-parking": { widths: [640, 960], width: 960, height: 720 },
  "feature-new-homes": { widths: [720, 1200], width: 1200, height: 600 },
  "seller-valuation": { widths: [640, 960], width: 960, height: 720 },
  "garage-row": { widths: [640, 960], width: 960, height: 720 },
  "novoshakhtinsk-entry-sign": { widths: [640, 960], width: 960, height: 720 },
  "apartment-open-plan": { widths: [640, 960], width: 960, height: 720 },
  "land-plot-izhs": { widths: [640, 960], width: 960, height: 720 },
  "ayuta-entry-sign": { widths: [640, 960], width: 960, height: 720 },
  "regional-apartment-street": { widths: [640, 960], width: 960, height: 720 },
  "residential-parking": { widths: [640, 960], width: 960, height: 720 },
  "detached-brick-house": { widths: [640, 960], width: 960, height: 720 },
  "warehouse-loading-yard": { widths: [640, 960], width: 960, height: 720 },
  "krasny-sulin-entry-sign": { widths: [640, 960], width: 960, height: 720 },
  "kamenolomni-entry-sign": { widths: [640, 960], width: 960, height: 720 },
  "commercial-street-retail": { widths: [640, 960], width: 960, height: 720 },
  "ayuta-railway-station": { widths: [640, 960], width: 960, height: 720 },
  "secondary-houses-street": { widths: [640, 960], width: 960, height: 720 },
  "neighborhood-private-sector": { widths: [640, 960], width: 960, height: 720 },
  "apartment-block-neighborhood": { widths: [640, 960], width: 960, height: 720 },
  "shakhty-brand-soft-daylight": { widths: [720, 1200, 1672], width: 1672, height: 941 }
};

function editorialImage(ctx, key, alt, { className = "", sizes = "(max-width: 760px) calc(100vw - 32px), 50vw", priority = false } = {}) {
  const image = editorialImages[key];
  if (!image) return "";
  const srcset = image.widths.map((width) => `${ctx.href(`assets/images/editorial/${key}-${width}.webp`)} ${width}w`).join(", ");
  const fallbackWidth = image.widths.at(-1);
  const mobileSource = image.mobile ? `<source media="(max-width: 600px)" type="image/webp" srcset="${ctx.href(`assets/images/editorial/${image.mobile.src}`)}" sizes="100vw">` : "";
  return `<picture${className ? ` class="${esc(className)}"` : ""} data-editorial-image="${esc(key)}">${mobileSource}<source type="image/webp" srcset="${srcset}" sizes="${esc(sizes)}"><img src="${ctx.href(`assets/images/editorial/${key}-${fallbackWidth}.webp`)}" width="${image.width}" height="${image.height}" alt="${esc(alt)}" loading="${priority ? "eager" : "lazy"}" decoding="async"${priority ? ' fetchpriority="high"' : ""}></picture>`;
}

const officeImages = {
  "office-interior": { widths: [640, 1200], width: 1200, height: 900 },
  "office-waiting-area": { widths: [640, 1200], width: 1200, height: 900 },
  "office-staircase": { widths: [640, 1200], width: 1200, height: 900 },
  "office-facade": { widths: [640, 1200], width: 1200, height: 900 }
};

function officeImage(ctx, key, alt, { className = "", sizes = "(max-width: 760px) calc(100vw - 32px), 50vw" } = {}) {
  const image = officeImages[key];
  if (!image) return "";
  const srcset = image.widths.map((width) => `${ctx.href(`assets/images/office/${key}-${width}.webp`)} ${width}w`).join(", ");
  const fallbackWidth = image.widths.at(-1);
  return `<picture${className ? ` class="${esc(className)}"` : ""}><source type="image/webp" srcset="${srcset}" sizes="${esc(sizes)}"><img src="${ctx.href(`assets/images/office/${key}-${fallbackWidth}.webp`)}" width="${image.width}" height="${image.height}" alt="${esc(alt)}" loading="lazy" decoding="async"></picture>`;
}

function listingPath(item) {
  return `listings/${item.id}.html`;
}

function listingPicture(ctx, image, { className = "", sizes = "(max-width: 760px) calc(100vw - 32px), 50vw", priority = false } = {}) {
  if (!image?.src) return "";
  const small = image.src.replace(/-1200\.webp$/u, "-640.webp");
  const srcset = small === image.src ? "" : `<source type="image/webp" srcset="${ctx.href(small)} 640w, ${ctx.href(image.src)} ${image.width}w" sizes="${esc(sizes)}">`;
  return `<picture${className ? ` class="${esc(className)}"` : ""}>${srcset}<img src="${ctx.href(image.src)}" width="${image.width}" height="${image.height}" alt="${esc(image.alt)}" loading="${priority ? "eager" : "lazy"}" decoding="async"${priority ? ' fetchpriority="high"' : ""}></picture>`;
}

function catalogPicture(ctx, image, { className = "", sizes = "(max-width: 760px) calc(100vw - 32px), 50vw", priority = false, fit = "cover" } = {}) {
  if (!image?.src) return "";
  const variants = (image.srcset || []).filter((item) => item?.src && Number.isFinite(item.width));
  const srcset = variants.length
    ? `<source type="image/webp" srcset="${variants.map((item) => `${ctx.href(item.src)} ${item.width}w`).join(", ")}" sizes="${esc(sizes)}">`
    : "";
  return `<picture${className ? ` class="${esc(className)}"` : ""}>${srcset}<img src="${ctx.href(image.src)}" width="${Number(image.width) || 960}" height="${Number(image.height) || 640}" alt="${esc(image.alt || "Изображение проекта")}" loading="${priority ? "eager" : "lazy"}" decoding="async" data-catalog-fit="${esc(fit)}"${priority ? ' fetchpriority="high"' : ""}></picture>`;
}

function listingCategory(item) {
  if (["new-house", "house-new"].includes(item.type)) return "new-house";
  if (["resale-house", "house-secondary"].includes(item.type)) return "secondary-house";
  if (item.type === "house-builder") return "builder-house";
  if (["apartment", "apartment-secondary"].includes(item.type)) return "apartment-secondary";
  if (item.type === "apartment-newbuild") return "apartment-newbuild";
  if (item.type === "commercial") return "commercial";
  if (["garage", "parking-space"].includes(item.type)) return "garage-parking";
  return item.type;
}

function visibleListings(ctx) {
  return newestListings(ctx.listings || [], Infinity);
}

function listingCard(ctx, item, { hot = false, searchScope = "", filterable = false, compact = false } = {}) {
  const payment = null;
  const location = ctx.locations.find((candidate) => candidate.slug === item.location);
  const cardFacts = [
    Number.isFinite(item.area) ? `${String(item.area).replace(".", ",")} м²` : null,
    Number.isInteger(item.rooms) ? item.rooms === 0 ? "Студия" : `${item.rooms} комн.` : null,
    Number.isFinite(item.landArea) ? `${String(item.landArea).replace(".", ",")} сот.` : null
  ].filter(Boolean);
  if (filterable && categoryForListing(item) === "houses") {
    // Quote the supplied feature intact. Do not infer connections or condition.
    for (const pattern of [/газ|отоплен|водоснабж|канализац|септик/iu, /ремонт|отделк|состояни/iu]) {
      const feature = item.features?.find(text => text.length <= 44 && pattern.test(text));
      if (feature && !cardFacts.includes(feature)) cardFacts.push(feature);
    }
  }
  const factsMarkup = cardFacts.length ? `<ul class="listing-card__facts">${cardFacts.map((fact) => `<li>${esc(fact)}</li>`).join("")}</ul>` : "";
  const filterAttributes = filterable ? ` data-product-card data-listing-id="${esc(item.id)}" data-price="${item.price ?? ""}" data-type="${categoryForListing(item)}" data-quick="${quickKeys(item).join(" ")}" data-scenarios="${scenarioKeys(item).join(" ")}" data-district-key="${districtFor(item)}" data-city="${esc(item.location)}" data-rooms="${esc(item.rooms ?? "")}" data-search="${esc([item.title, item.address, item.description].join(" ").toLocaleLowerCase("ru-RU"))}"` : "";
  const searchAttributes = searchScope ? ` data-location-listing data-search-scope="${esc(searchScope)}" data-listing-id="${esc(item.id)}" data-listing-location="${esc(item.location)}" data-listing-category="${esc(categoryForListing(item))}" data-listing-price="${Number.isFinite(item.price) ? esc(item.price) : ""}"` : "";
  const sizes = compact ? "(max-width: 760px) 36vw, (max-width: 1000px) 20vw, 176px" : hot ? "(max-width: 820px) calc(100vw - 32px), 52vw" : "(max-width: 760px) calc(100vw - 64px), 38vw";
  return `<article class="listing-card${hot ? " listing-card--hot" : ""}"${searchAttributes}${filterAttributes} data-reveal>
    <a class="listing-card__media" href="${ctx.href(listingPath(item))}" data-analytics="property_card_open">${listingPicture(ctx, item.image, { sizes })}</a>
    <div class="listing-card__body"><p class="listing-card__location">${esc(item.address || location?.name || "Территория уточняется")}</p><h3><a href="${ctx.href(listingPath(item))}">${esc(item.title)}</a></h3><div class="listing-card__price">${Number.isFinite(item.price) ? formatPrice(item.price) : "Цена по запросу"}</div><p data-listing-status>${ACTIVE_LABEL}</p>${factsMarkup}${compact ? "" : `<p>${esc(shortDescription(item.description))}</p>`}${payment ? `<strong>${esc(payment.replace("Ориентир по платежу — ", ""))}</strong>` : ""}<a class="listing-card__cta" href="${ctx.href(listingPath(item))}">Смотреть объект <span aria-hidden="true">↗</span></a>${compact ? "" : compareToggle(esc(item.id))}</div>
  </article>`;
}

function navigationItems(ctx, items, active, mobile = false) {
  return items.map((item) => {
    const childActive = item.children?.some((child) => child[2] === active);
    const current = item.key === active || childActive;
    if (!item.children) return `<a class="nav-link" href="${ctx.href(item.href)}"${current ? ' aria-current="page"' : ""}>${esc(item.label)}</a>`;
    return `<details class="nav-menu${mobile ? " nav-menu--mobile" : ""}" data-nav-menu><summary aria-expanded="false"${current ? ' aria-current="page"' : ""}><span>${esc(item.label)}</span><span class="nav-menu__indicator" aria-hidden="true"><svg viewBox="0 0 16 16" focusable="false"><path d="m4 6 4 4 4-4"/></svg></span></summary><div class="nav-menu__panel">${item.children.map(([label, href, key]) => `<a href="${ctx.href(href)}"${href === comparisonPath ? " data-comparison-link" : ""}${key === active ? ' aria-current="page"' : ""}>${esc(label)}</a>`).join("")}</div></details>`;
  }).join("");
}

function header(ctx, active) {
  return `<header class="site-header" data-site-header>
    <div class="container site-header__inner">
      <div class="site-header__top">
        ${brand(ctx)}
        <nav class="utility-nav" aria-label="Навигация по офису">${navigationItems(ctx, utilityNavigation(ctx), active)}</nav>
        <div class="header-actions">${ctx.currentListing ? `<span class="listing-header-contact">${phoneControl(ctx, ctx.currentListing, listingAgent(ctx, ctx.currentListing), "header")}</span>` : `<a class="header-phone" href="${ctx.site.phoneHref}" data-analytics="phone_click"><span>Позвонить</span><strong>${esc(ctx.site.phone)}</strong></a>`}<a class="button button--primary header-cta" href="${ctx.href("sell.html")}">Продать объект</a><button class="menu-toggle" type="button" aria-label="Открыть меню" aria-expanded="false" aria-controls="mobile-drawer" data-menu-toggle><span></span><span></span></button></div>
      </div>
      <nav class="category-nav" aria-label="Виды недвижимости">${navigationItems(ctx, primaryNavigation, active)}</nav>
    </div>
  </header><div class="mobile-drawer" id="mobile-drawer" aria-hidden="true" inert>
    <div class="mobile-drawer__scrim" data-drawer-close></div>
    <div class="mobile-drawer__panel" role="dialog" aria-modal="true" aria-label="Меню сайта">
      <div class="mobile-drawer__top">${brand(ctx)}<button class="icon-button mobile-drawer__close" type="button" aria-label="Закрыть меню" data-drawer-close>×</button></div>
      <nav class="mobile-drawer__nav" aria-label="Мобильная навигация"><div class="mobile-drawer__group"><span>Недвижимость</span>${navigationItems(ctx, primaryNavigation, active, true)}</div><div class="mobile-drawer__group"><span>Офис и материалы</span>${navigationItems(ctx, utilityNavigation(ctx), active, true)}</div><a class="button button--primary mobile-drawer__sell" href="${ctx.href("sell.html")}">Продать объект</a></nav>
      <div class="mobile-drawer__contact">${ctx.currentListing ? phoneControl(ctx, ctx.currentListing, listingAgent(ctx, ctx.currentListing), "mobile_menu") : `<a class="button button--primary" href="${ctx.site.phoneHref}" data-analytics="phone_click">${esc(ctx.site.phone)}</a>`}<a href="mailto:${esc(ctx.site.email)}" data-analytics="email_click">${esc(ctx.site.email)}</a><span>${esc(ctx.site.address)}</span>${socialLinks(ctx, "social-links social-links--drawer")}</div>
    </div>
  </div>`;
}

function footer(ctx) {
  return `<footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">${brand(ctx)}<p>Покупка, продажа и предварительная оценка недвижимости в Шахтах и соседних территориях.</p></div>
      <div><h2>Недвижимость</h2><a href="${ctx.href("apartments.html")}">Квартиры</a><a href="${ctx.href("houses.html")}">Дома</a><a href="${ctx.href("lands.html")}">Участки</a><a href="${ctx.href("commercial.html")}">Коммерческая</a><a href="${ctx.href("garages-parking.html")}">Гаражи и парковка</a></div>
      <div><h2>Клиентам</h2><a href="${ctx.href("sell.html")}">Продать</a><a href="${ctx.href("valuation.html")}">Оценка</a><a href="${ctx.href("mortgage.html")}">Ипотечный сценарий</a><a href="${ctx.href("guides/index.html")}">Полезные материалы</a></div>
      <div><h2>Офис</h2><a href="${ctx.href("team/index.html")}">Команда</a><a href="${ctx.href("team/maria-voronina.html")}">Мария Воронина</a><a href="${ctx.href("team/olga-chernenko.html")}">Ольга Черненко</a><a href="${ctx.href("team/yana-efimchenko.html")}">Яна Ефимченко</a><a href="${ctx.href("contacts.html")}">Контакты</a>${legalLinks(ctx)}</div>
      <address><h2>Связаться</h2>${ctx.currentListing ? phoneControl(ctx, ctx.currentListing, listingAgent(ctx, ctx.currentListing), "footer") : `<a href="${ctx.site.phoneHref}" data-analytics="phone_click">${esc(ctx.site.phone)}</a>`}<a href="mailto:${esc(ctx.site.email)}" data-analytics="email_click">${esc(ctx.site.email)}</a><span>${esc(ctx.site.address)} · этаж 2</span>${ctx.site.officeHours ? `<span>${esc(ctx.site.officeHours.label)}</span>` : ""}${ctx.site.maps ? `<a href="${esc(ctx.site.maps.yandex.url)}" target="_blank" rel="noopener noreferrer">Читать отзывы об офисе на Яндекс Картах</a>` : ""}${socialLinks(ctx, "social-links social-links--footer")}</address>
    </div>
    <div class="container footer-bottom"><span>© ${new Date().getFullYear()} ${esc(ctx.site.displayName)}</span><span>Обсудите подбор и условия покупки с офисом Домиан на Маяковского</span></div>
  </footer>`;
}

function breadcrumbs(ctx, items) {
  if (!items?.length) return "";
  return `<nav class="breadcrumbs container" aria-label="Хлебные крошки"><ol>${items.map((item, index) => `<li>${index === items.length - 1 ? `<span aria-current="page">${esc(item.label)}</span>` : `<a href="${ctx.href(item.href)}">${esc(item.label)}</a>`}</li>`).join("")}</ol></nav>`;
}

const choiceGuide = "kvartira-ili-dom-v-shakhtah";
const yardGuide = "dom-v-kamenolomnyah-dvor-i-planirovka";
const saleGuide = "cena-prodazhi-kvartiry-v-shakhtah";
const houseGuide = "dom-ot-zastroyshchika-ili-vtorichka-shakhty";
const roomGuide = "odnokomnatnaya-kvartira-centr-hbk-shakhty";

function decisionLinks(ctx, path) {
  const slugs = {
    "apartments.html": [choiceGuide, roomGuide], "houses.html": [choiceGuide],
    "sell.html": [saleGuide], "valuation.html": [saleGuide],
    "builder-houses.html": [houseGuide], "secondary-houses.html": [houseGuide],
    "newbuilds.html": ["novocherkassk-ili-rostov-iz-shakht"],
    "kvartiry-v-centre-shakhty.html": [roomGuide],
    "secondary-apartments.html": ["kvartira-s-agv-shakhty"]
  }[path];
  if (!slugs) return "";
  const links = (ctx.guides || []).filter(g => slugs.includes(g.slug)).map(g =>
    `<a class="text-link" href="${ctx.href('guides/' + g.slug + '.html')}">${esc(g.title)} ↗</a>`);
  if (["secondary-apartments.html", "secondary-houses.html"].includes(path)) {
    const flat = path === "secondary-apartments.html";
    links.unshift(`<a class="text-link" href="${ctx.href(flat ? 'sell.html?owner=apartment#lead-form-section' : 'sell.html?owner=house#lead-form-section')}">${flat ? "Продать свою квартиру" : "Продать свой дом"} ↗</a>`);
  }
  return `<div class="container decision-links">${["apartments.html", "houses.html"].includes(path) ? priceSummary(ctx, path) : path === "valuation.html" ? priceSummary(ctx) : ""}${links.join("")}</div>`;
}

function hero(ctx, page) {
  const facts = page.factLinks ? page.factLinks.map(([label, url]) =>
    `<li><a class="text-link" href="${ctx.href(url)}">${esc(label)} ↗</a></li>`).join("") :
    (page.heroFacts || []).map((item) => `<li>${esc(item)}</li>`).join("");
  const heroImageKey = page.heroImage || ({
    home: "hero-house",
    construction: "hero-house",
    houses: "suburban-house",
    apartments: "premium-living",
    lands: "house-yard"
  })[page.slug || page.pageType];
  const visual = page.pageType === "home" ? renderDistrictMap(ctx) : page.person
    ? `<div class="hero-agent" data-reveal>
        ${personPicture(ctx, page.person, "(max-width: 820px) calc(100vw - 32px), 40vw", { priority: true })}
        <div class="hero-agent__caption"><strong>${esc(page.person.shortName || page.person.name)}</strong><span>${esc(page.person.role)}</span></div>
      </div>`
    : page.catalogMedia
    ? `<div class="hero-media" data-reveal>${catalogPicture(ctx, page.catalogMedia, {className:'hero-media__picture', sizes:'(max-width: 820px) calc(100vw - 32px), 44vw', priority:true})}<div class="hero-media__caption"><span>${esc(page.heroMediaLabel)}</span><strong>${esc(page.heroMediaLocation)}</strong></div></div>`
    : heroImageKey
    ? `<div class="hero-media" data-reveal>
        ${editorialImage(ctx, heroImageKey, page.heroImageAlt || "Современная жилая недвижимость", { className: "hero-media__picture", sizes: "(max-width: 820px) calc(100vw - 32px), 44vw", priority: true })}
        <div class="hero-media__caption"><span>${esc(page.heroMediaLabel || "Недвижимость")}</span><strong>${esc(page.heroMediaLocation || "Шахты и рядом")}</strong></div>
        <span class="hero-media__drawing" aria-hidden="true"></span>
      </div>`
    : `<div class="architectural-card" aria-label="Схема подбора нового дома" data-reveal>
        <span class="architectural-card__label">профиль дома</span>
        <div class="house-plan" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
        <div class="architectural-card__meta"><span>объект</span><span>критерии</span><span>сделка</span></div>
        <strong>ШХ · 01</strong>
      </div>`;
  const secondary = `${entry(ctx, page.pageType === "home" ? "home" : page.path, esc)}
        ${page.geoLinks ? `<nav class="hero-locations" aria-label="Территории работы">${ctx.locations.map((location) => `<a href="${ctx.href(`locations/${location.slug}.html`)}">${esc(location.name)}</a>`).join("")}</nav>` : page.geo ? `<p class="hero-geo">${esc(page.geo)}</p>` : ""}
        ${facts ? `<ul class="hero-facts">${facts}</ul>` : ""}`;
  return `<section class="page-hero page-hero--${esc(page.pageType || "standard")}">
    <div class="blueprint-grid" aria-hidden="true"></div>
    <div class="container page-hero__layout">
      <div class="page-hero__copy" data-reveal>
        <p class="eyebrow">${esc(page.eyebrow)}</p>
        <h1>${esc(page.h1)}</h1>
        <p class="hero-lead">${esc(page.lead)}${page.inventoryLink || ""}</p>
        <div class="hero-actions">
          <a class="button button--primary" href="${ctx.href(page.primaryCta.href)}"${page.slug === "sell" ? " data-seller-action" : ""}${page.primaryCta.event ? ` data-analytics="${esc(page.primaryCta.event)}"` : ""}>${esc(page.primaryCta.label)}</a>
          <a class="button button--ghost" href="${ctx.href(page.secondaryCta.href)}">${esc(page.secondaryCta.label)}</a>
          ${page.tertiaryCta ? `<a class="button button--text" href="${ctx.href(page.tertiaryCta.href)}">${esc(page.tertiaryCta.label)}</a>` : ""}
        </div>
        ${page.pageType !== "home" ? secondary : ""}
      </div>
      ${visual}
      ${page.pageType === "home" ? `<div class="home-hero-secondary">${secondary}</div>` : ""}
    </div>
  </section>`;
}

function homeHotOffersSection(ctx) {
  const available = visibleListings(ctx);
  const items = [
    ...available.filter((item) => listingCategory(item).startsWith("apartment")).slice(0, 2),
    ...available.filter((item) => ["new-house", "secondary-house"].includes(listingCategory(item))).slice(0, 2),
    ...available.filter((item) => listingCategory(item) === "land").slice(0, 2)
  ];
  if (!items.length) return "";
  return `<section class="section home-hot-offers" id="hot-offers" data-home-section="hot-offers"><div class="container"><div class="section-heading"><div><p class="eyebrow">Предложения в Шахтах</p><h2>Свежие предложения в Шахтах</h2></div><p>Выберите квартиру, дом или участок и запишитесь на просмотр.</p></div><div class="home-hot-offers__grid listing-grid" data-reveal-group>${items.map((item) => listingCard(ctx, item)).join("")}</div></div></section>`;
}

const nextStep = "Агент позвонит, уточнит задачу и предложит следующий шаг";

function homeRequestSection(ctx) {
  const typeOptions = requestTypes.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
  const locationOptions = ctx.locations.map((location) => `<option value="${esc(location.name)}">${esc(location.name)}</option>`).join("");
  return `<section class="section home-request" id="request" data-home-section="request"><div class="container home-request__shell"><div class="home-request__intro" id="lead-form-section"><p class="eyebrow">Подбор под ваш запрос</p><h2>Что обязательно должно быть в новом жилье?</h2><p>${ctx.site.web3formsAccessKey ? nextStep : "Выберите критерии, затем свяжитесь с офисом напрямую для подбора актуальных вариантов."}</p>${!ctx.site.web3formsAccessKey ? `<div class="direct-contact"><a href="${ctx.site.phoneHref}" data-analytics="phone_click">${esc(ctx.site.phone)}</a><a href="mailto:${esc(ctx.site.email)}" data-analytics="email_click">${esc(ctx.site.email)}</a></div>` : ""}</div><form class="home-request__form" data-home-request-builder${ctx.site.web3formsAccessKey ? ' method="post" data-lead-form data-lead-compact data-source-cta="home-request"' : ""} novalidate>${ctx.site.web3formsAccessKey ? `<p data-lead-fallback><a class="text-link" href="${ctx.site.phoneHref}">Позвонить в офис</a></p><fieldset data-lead-fields disabled><div class="honeypot" aria-hidden="true"><label>Не заполняйте<input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off"></label></div>` : ""}<input type="hidden" name="goal" value="buy"><input type="hidden" name="service"><input type="hidden" name="property_type"><input type="hidden" name="territory"><input type="hidden" name="message"><details class="wishes"><summary>Уточнить пожелания</summary><label><span>Что ищете</span><select name="requestType"><option value="">Выберите тип</option>${typeOptions}</select></label><label><span>Территория</span><select name="requestLocation"><option value="">Несколько территорий</option>${locationOptions}</select></label><label><span>Бюджет</span><select name="requestBudget"><option value="">Обсудить</option><option>до 2 млн ₽</option><option>2–4 млн ₽</option><option>4–7 млн ₽</option><option>7–10 млн ₽</option><option>10–15 млн ₽</option><option>свыше 15 млн ₽</option></select></label>${ctx.site.web3formsAccessKey ? `<label><span>Обязательное условие</span><input data-requirement placeholder="Например, спальня внизу"></label></details><label><span>Телефон</span><input name="phone" type="tel" autocomplete="tel" inputmode="tel" required placeholder="+7 999 123-45-67"></label>` : "</details>"}${ctx.site.web3formsAccessKey ? formConsent(ctx) : ""}<button class="button button--primary" type="submit">${ctx.site.web3formsAccessKey ? "Запросить подборку" : "Обсудить подбор"}</button><p class="home-request__status" data-home-request-status data-form-status role="status" hidden></p>${ctx.site.web3formsAccessKey ? "</fieldset>" : ""}</form><ol class="home-request__steps"><li><span>01</span><strong>Получаем критерии</strong><p>Тип, территория, бюджет и важные детали.</p></li><li><span>02</span><strong>Проверяем актуальность</strong><p>Уточняем предложения, цены и характеристики.</p></li><li><span>03</span><strong>Сравниваем варианты</strong><p>По условиям, документам и полному бюджету.</p></li></ol></div></section>`;
}

function homeSellerSection(ctx) {
  return `<section class="section home-seller" data-home-section="seller"><div class="container home-seller__layout"><div><p class="eyebrow">Собственникам</p><h2>Сколько останется после продажи?</h2><p>Начнём с похожих объявлений в вашем районе. Обсудим состояние, срок освобождения и сумму, которая нужна после продажи.</p><div class="hero-actions"><a class="button button--primary" href="${ctx.href("valuation.html")}">Запросить оценку</a><a class="text-link" href="${ctx.href("sell.html#move")}">Посчитать доплату за переезд</a></div></div><div class="home-seller__media">${editorialImage(ctx, "sell-property-cta", "Светлый интерьер подготовленной к продаже квартиры", { sizes: "(max-width: 820px) calc(100vw - 32px), 48vw" })}</div></div></section>`;
}

function homeLocationsSection(ctx) {
  return `<section class="section home-locations" data-home-section="locations"><div class="container"><div class="home-locations__heading"><div><p class="eyebrow">Территории</p><h2>Шахты и соседние территории</h2></div><p>Сравниваем конкретные адреса, маршруты и параметры недвижимости в каждой локации.</p></div><div class="home-locations__layout"><figure class="home-locations__illustration"><div class="home-locations__media">${editorialImage(ctx, "shakhty-brand-soft-daylight", "Фирменная художественная иллюстрация: объёмная надпись «ШАХТЫ», красное сердце, здания и логотип «Домиан»", { sizes: "(max-width: 820px) calc(100vw - 32px), (max-width: 1288px) calc(100vw - 48px), 1240px" })}</div><figcaption>Фирменная художественная иллюстрация «Домиан · Шахты»</figcaption></figure><div class="home-locations__grid">${ctx.locations.map((location, index) => {
    const media = locationMedia[location.slug];
    return `<a class="home-location-card" href="${ctx.href(`locations/${location.slug}.html`)}">${editorialImage(ctx, media.card, media.cardAlt, { className: "home-location-card__media", sizes: `${index === ctx.locations.length - 1 ? "(max-width: 600px) calc(100vw - 32px), " : "(max-width: 379px) calc(100vw - 32px), (max-width: 600px) calc((100vw - 32px) / 2), "}(max-width: 820px) calc((100vw - 32px) / 3), (max-width: 1220px) calc((100vw - 48px) / 3), (max-width: 1288px) calc((100vw - 48px) / 5), 248px` })}<i class="home-location-card__veil" aria-hidden="true"></i><span>${String(index + 1).padStart(2, "0")}</span><strong>${esc(location.name)}</strong><small>${esc(location.administrativeName)}</small><b aria-hidden="true">↗</b></a>`;
  }).join("")}</div></div></div></section>`;
}

function homeExpertiseSection(ctx, guides) {
  const selected = [choiceGuide, yardGuide, saleGuide].map(slug => guides.find(g => g.slug === slug)).filter(Boolean);
  const items = [...new Set([...selected, ...guides])].slice(0, 3);
  return `<section class="section home-expertise" data-home-section="expertise"><div class="container">${sectionHeading({ kicker: "Локальная экспертиза", title: "Что выбрать и за сколько продавать в Шахтах и рядом", intro: "Разберитесь в документах, районах и расходах до выбора объекта." })}<div class="home-expertise__grid">${items.map((guide, index) => `<a href="${ctx.href(`guides/${guide.slug}.html`)}"><span>${String(index + 1).padStart(2, "0")}</span><h3>${esc(guide.title)}</h3><p>${esc(guide.description)}</p><strong>Читать материал ↗</strong></a>`).join("")}</div><a class="text-link" href="${ctx.href("guides/index.html")}">Все полезные материалы ↗</a></div></section>`;
}

function teamLifePicture(ctx, item, sizes) {
  const srcset = item.widths.map((width) => `${ctx.href(`assets/images/team-life/${item.key}-${width}.webp`)} ${width}w`).join(", ");
  const fallbackWidth = item.widths.includes(640) ? 640 : item.widths[0];
  const height = Math.round(item.height * fallbackWidth / item.width);
  return `<picture><source type="image/webp" srcset="${srcset}" sizes="${esc(sizes)}"><img src="${ctx.href(`assets/images/team-life/${item.key}-${fallbackWidth}.webp`)}" width="${fallbackWidth}" height="${height}" alt="${esc(item.alt)}" loading="lazy" decoding="async"></picture>`;
}

function teamLifeSection(ctx, { limit = 0, teaser = false } = {}) {
  const life = ctx.teamLife;
  if (!life?.items?.length) return "";
  const items = limit ? life.items.slice(0, limit) : life.items;
  const figure = (item) => `<figure class="team-life__item"><a href="${ctx.href(`assets/images/team-life/${item.key}-${item.widths.at(-1)}.webp`)}" target="_blank" rel="noopener" aria-label="${esc(`Открыть фото: ${item.caption}`)}">${teamLifePicture(ctx, item, teaser ? "(max-width: 760px) calc(100vw - 32px), 33vw" : "(max-width: 600px) calc(100vw - 32px), (max-width: 980px) 50vw, 33vw")}</a><figcaption>${esc(item.caption)}</figcaption></figure>`;
  const firstItems = teaser ? items : items.slice(0, 6);
  const gallery = `<div class="team-life__grid${teaser ? " team-life__grid--teaser" : ""}">${firstItems.map(figure).join("")}</div>${!teaser && items.length > 6 ? `<details class="team-life__more"><summary>Ещё фотографии команды — ${items.length - 6}</summary><div class="team-life__grid">${items.slice(6).map(figure).join("")}</div></details>` : ""}`;
  const highlights = !teaser && life.highlights?.length ? `<ul class="team-life__highlights">${life.highlights.map((item) => `<li><strong>${esc(item.value)}</strong><span>${esc(item.text)}</span></li>`).join("")}</ul>` : "";
  const recruitment = !teaser && life.recruitment ? `<div class="team-life__recruit" id="join-team"><div><p class="eyebrow">Домиан · Маяковского, 18А</p><h3>${esc(life.recruitment.title)}</h3><p>${esc(life.recruitment.text)}</p></div><div class="team-life__recruit-actions"><a class="button button--primary" href="mailto:${esc(ctx.site.email)}?subject=${encodeURIComponent('Хочу в команду Домиан · Шахты')}" data-analytics="email_click">${esc(life.recruitment.label)}</a><a class="text-link" href="${ctx.site.phoneHref}" data-analytics="phone_click">Позвонить в офис</a></div></div>` : "";
  const action = teaser ? `<a class="button button--ghost" href="${ctx.href("team/index.html#team-life")}">Вся команда и жизнь офиса</a>` : "";
  return `<section class="section team-life${teaser ? " team-life--teaser" : ""}" id="team-life"${teaser ? ' data-home-section="team-life"' : ""}><div class="container">${sectionHeading({ kicker: "Жизнь команды", title: teaser ? "Команда, которая работает и отдыхает вместе" : "Работаем и отдыхаем вместе", intro: life.intro })}${highlights}${gallery}${recruitment}${action ? `<div class="team-life__action">${action}</div>` : ""}</div></section>`;
}

function homeOfficeSection(ctx) {
  return `<section class="section owner-section home-office" data-home-section="team"><div class="container home-office__layout">${ownerPortrait(ctx)}<div><p class="eyebrow">Команда на Маяковского</p><h2>Мария Воронина — собственник офиса</h2><p>Обсудить покупку или продажу можно в офисе на Маяковского, 18А.</p><p>Ольга Черненко — агент по продаже недвижимости и кадастровый инженер.</p><address><strong>${esc(ctx.site.address)}</strong><a href="${ctx.site.phoneHref}" data-analytics="phone_click">${esc(ctx.site.phone)}</a><a href="mailto:${esc(ctx.site.email)}" data-analytics="email_click">${esc(ctx.site.email)}</a></address><div class="owner-actions"><a class="button button--primary" href="${ctx.href("team/index.html")}">Вся команда</a><a class="button button--ghost" href="${ctx.href("contacts.html")}">Контакты офиса</a></div>${ctx.site.maps?.yandex?.url ? `<a class="text-link" href="${esc(ctx.site.maps.yandex.url)}" target="_blank" rel="noopener noreferrer">Читать отзывы об офисе на Яндекс Картах</a>` : ""}${socialLinks(ctx, "social-links social-links--owner")}</div></div></section>`;
}

function cardsSection(ctx, section) {
  return `<section class="section"><div class="container">
    ${sectionHeading(section)}
    <div class="card-grid" data-reveal-group>${section.items.map((item) => {
      const content = `<span class="card-index">${esc(item.index || "•")}</span><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p>${item.href ? `<span class="text-link">Подробнее <span aria-hidden="true">↗</span></span>` : ""}`;
      return item.href ? `<a class="info-card info-card--link" href="${ctx.href(item.href)}" data-reveal>${content}</a>` : `<article class="info-card" data-reveal>${content}</article>`;
    }).join("")}</div>
  </div></section>`;
}

function criteriaSection(section) {
  return `<section class="section section--ink"><div class="container criteria-layout">
    <div class="criteria-copy" data-reveal><p class="eyebrow">${esc(section.kicker || "")}</p><h2>${esc(section.title || "")}</h2>${section.intro ? `<p class="criteria-intro">${esc(section.intro)}</p>` : ""}</div>
    <ol class="criteria-list" data-reveal-group>${section.items.map((item, index) => `<li data-reveal><span>${String(index + 1).padStart(2, "0")}</span><strong>${esc(item)}</strong></li>`).join("")}</ol>
  </div></section>`;
}

const requestTypes = [
  ["apartment", "Квартира"],
  ["house", "Дом"],
  ["land", "Земельный участок"],
  ["commercial", "Коммерческая недвижимость"],
  ["garage-parking", "Гараж или парковочное место"]
];

function requestBuilder(ctx, { defaultType = "", defaultMarket = "", defaultGoal = "buy", compact = false } = {}) {
  const typeOptions = requestTypes.map(([value, label]) => `<option value="${value}"${value === defaultType ? " selected" : ""}>${label}</option>`).join("");
  const locationOptions = ctx.locations.map((location) => `<option value="${esc(location.name)}">${esc(location.name)}</option>`).join("");
  return `<form class="request-builder${compact ? " request-builder--compact" : ""}" data-request-builder aria-label="Конструктор заявки на подбор недвижимости">
    <label><span>Цель обращения</span><select name="requestGoal" required><option value="buy"${defaultGoal === "buy" ? " selected" : ""}>Купить</option><option value="sell"${defaultGoal === "sell" ? " selected" : ""}>Продать</option><option value="valuation"${defaultGoal === "valuation" ? " selected" : ""}>Предварительно оценить</option></select></label>
    <label><span>Тип недвижимости</span><select name="requestType" required><option value="">Выберите направление</option>${typeOptions}</select></label>
    <label data-request-field="market"><span>Рынок</span><select name="requestMarket"><option value="">Не определено</option><option value="secondary"${defaultMarket === "secondary" ? " selected" : ""}>Вторичный</option><option value="primary"${defaultMarket === "primary" ? " selected" : ""}>Первичный / новый объект</option></select></label>
    <label><span>Территория</span><select name="requestLocation"><option value="">Рассмотрю несколько</option>${locationOptions}</select></label>
    <label><span>Бюджет</span><select name="requestBudget"><option value="">Обсудить</option><option>до 2 млн ₽</option><option>2–4 млн ₽</option><option>4–7 млн ₽</option><option>7–10 млн ₽</option><option>10–15 млн ₽</option><option>свыше 15 млн ₽</option></select></label>
    <label data-request-field="apartment"><span>Комнаты</span><select name="requestRooms"><option value="">Не определено</option><option value="studio">Студия</option><option value="1">1</option><option value="2">2</option><option value="3+">3 и больше</option></select></label>
    <label data-request-field="house"><span>Площадь дома</span><select name="requestArea"><option value="">Не определено</option><option>до 80 м²</option><option>80–120 м²</option><option>120–180 м²</option><option>от 180 м²</option></select></label>
    <label data-request-field="land house"><span>Размер участка</span><select name="requestLand"><option value="">Не определено</option><option>до 5 соток</option><option>5–8 соток</option><option>8–12 соток</option><option>от 12 соток</option></select></label>
    <label data-request-field="commercial"><span>Коммерческий тип</span><select name="requestCommercial"><option value="">Уточнить</option><option>Свободное назначение</option><option>Торговое помещение</option><option>Офис</option><option>Склад</option><option>Производственный объект</option><option>Коммерческий участок</option></select></label>
    <label data-request-field="garage-parking"><span>Гараж или место</span><select name="requestParking"><option value="">Уточнить</option><option>Гараж</option><option>Машиноместо</option><option>Парковочное место</option></select></label>
    <div class="request-builder__action"><button class="button button--primary" type="submit">${ctx.site.web3formsAccessKey ? "Передать критерии" : "Показать контакты"}</button><small>Офис уточнит направление и предложит следующий шаг.</small></div>
    <p class="request-builder__status" data-request-builder-status role="status" hidden></p>
  </form>`;
}

function quickFilterSection(ctx) {
  return `<section class="quick-search" id="quick-search"><div class="container quick-search__shell" data-reveal>
    <div class="quick-search__intro"><p class="eyebrow">Быстрый подбор</p><h2>Соберите запрос за минуту</h2><p>${ctx.site.web3formsAccessKey ? "Критерии автоматически перейдут в форму обращения." : "Соберите критерии и обсудите варианты с офисом напрямую."}</p></div>
    ${requestBuilder(ctx)}
  </div></section>`;
}

function showcaseCard(ctx, item) {
  return `<article class="showcase-card" data-showcase-card data-category="${esc(item.category)}" data-reveal>
    <div class="showcase-card__media">
      ${editorialImage(ctx, item.image, item.imageAlt, { sizes: "(max-width: 600px) calc(100vw - 64px), (max-width: 1024px) 44vw, 30vw" })}
    </div>
    <div class="showcase-card__body">
      <p class="showcase-card__category">${esc(item.categoryLabel)}</p>
      <h3>${esc(item.title)}</h3>
      <p>${esc(item.text)}</p>
      <a class="showcase-card__cta" href="#lead-form-section" data-lead-category="${esc(item.category)}" data-lead-label="${esc(item.title)}">Получить актуальную подборку <span aria-hidden="true">↗</span></a>
    </div>
  </article>`;
}

function showcaseGrid(ctx, items) {
  return `<div class="showcase-grid" data-showcase-grid data-reveal-group>${items.map((item) => showcaseCard(ctx, item)).join("")}</div>`;
}

function showcaseSection(ctx) {
  const items = ctx.showcase || [];
  const filters = [
    ["all", "Все направления"],
    ["apartment-secondary", "Вторичные квартиры"],
    ["apartment-newbuild", "Новостройки"],
    ["new-house", "Новые дома"],
    ["secondary-house", "Вторичные дома"],
    ["land", "Участки"],
    ["commercial", "Коммерция"],
    ["garage-parking", "Гаражи и парковка"]
  ];
  return `<section class="section showcase-section" id="showcase"><div class="container">
    ${sectionHeading({ kicker: "Навигатор рынка", title: "Направления подбора недвижимости", intro: "Десять карточек помогают быстро выбрать нужный сегмент рынка и перейти к подходящему запросу." })}
    <div class="showcase-filter" data-showcase-filters aria-label="Фильтр витрины">${filters.map(([value, label], index) => `<button type="button" data-showcase-filter="${value}"${index === 0 ? ' class="is-active" aria-pressed="true"' : ' aria-pressed="false"'}>${label}</button>`).join("")}</div>
    ${showcaseGrid(ctx, items)}
  </div></section>`;
}

function propertyDirectionsSection(ctx) {
  const items = [
    { category: "apartment", title: "Квартиры", text: "Вторичный рынок и новостройки, от студий до квартир с тремя и более комнатами.", href: "apartments.html", label: "Выбрать квартиру", image: "modern-apartment-house", alt: "Современный многоквартирный дом" },
    { category: "new-house", title: "Новые дома", text: "Готовность, комплектация, инженерия, участок и документы.", href: "construction.html", label: "Смотреть новые дома", image: "detached-brick-house", alt: "Современный одноэтажный кирпичный дом" },
    { category: "house", title: "Дома", text: "Новые, вторичные, от застройщиков и дома с участком.", href: "houses.html", label: "Выбрать формат дома", image: "category-houses", alt: "Частный дом в жилом окружении" },
    { category: "land", title: "Участки", text: "Под строительство, с коммуникациями или существующим домом.", href: "lands.html", label: "Выбрать участок", image: "land-plot-izhs", alt: "Свободный земельный участок в частном секторе" },
    { category: "commercial", title: "Коммерческая недвижимость", text: "ПСН, торговля, офисы, склады, производство и коммерческая земля.", href: "commercial.html", label: "Описать задачу бизнеса", image: "commercial-street-retail", alt: "Коммерческое помещение с витринным фасадом" },
    { category: "garage-parking", title: "Гаражи и парковка", text: "Гаражи, машиноместа и парковочные места с проверкой статуса и доступа.", href: "garages-parking.html", label: "Выбрать формат", image: "garage-row", alt: "Ряд кирпичных гаражей с металлическими воротами" }
  ];
  return `<section class="section directions-section" id="property-directions"><div class="container">
    ${sectionHeading({ kicker: "Основные виды недвижимости", title: "Весь основной рынок — в понятных направлениях", intro: "Квартиры и вторичный рынок видны сразу. Новые дома остаются сильным самостоятельным направлением." })}
    <div class="direction-grid" data-reveal-group>${items.map((item, index) => `<a class="direction-card${index === 0 ? " direction-card--featured" : ""}" href="${ctx.href(item.href)}" data-lead-category="${esc(item.category)}" data-lead-label="${esc(item.title)}" data-reveal>
      ${editorialImage(ctx, item.image, item.alt, { sizes: index === 0 ? "(max-width: 820px) calc(100vw - 32px), 52vw" : "(max-width: 820px) calc(100vw - 32px), 24vw" })}
      <span class="direction-card__veil" aria-hidden="true"></span><span class="direction-card__number">${String(index + 1).padStart(2, "0")}</span>
      <div><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p><strong>${esc(item.label)} ↗</strong></div>
    </a>`).join("")}</div>
  </div></section>`;
}

function homeScenariosSection(ctx) {
  const items = [
    { index: "01", title: "Вторичная квартира", text: "Сравнить дом, планировку, состояние, право и полный бюджет.", image: "secondary-apartment-interior", category: "apartment-secondary", href: "secondary-apartments.html" },
    { index: "02", title: "Новый готовый дом", text: "Проверить фактическую готовность, участок, инженерию и передачу.", image: "hero-house", category: "new-house", href: "construction.html" },
    { index: "03", title: "Коммерческий запрос", text: "Связать формат помещения с деятельностью, доступом и мощностями.", image: "client-meeting", category: "commercial", href: "commercial.html" }
  ];
  return `<section class="section section--ink scenarios-section"><div class="container">
    ${sectionHeading({ kicker: "Разные задачи", title: "Один офис — разные сценарии рынка", intro: "Начинаем с типа недвижимости и цели, затем собираем применимые критерии." })}
    <div class="scenario-grid" data-reveal-group>${items.map((item) => `<article class="scenario-card" data-reveal>
      ${editorialImage(ctx, item.image, item.title, { sizes: "(max-width: 760px) calc(100vw - 32px), 31vw" })}
      <div><span>${item.index}</span><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p><a href="${ctx.href(item.href)}" data-lead-category="${esc(item.category)}" data-lead-label="${esc(item.title)}">Открыть направление ↗</a></div>
    </article>`).join("")}</div>
  </div></section>`;
}

function sellerSection(ctx) {
  return `<section class="section seller-section"><div class="container seller-layout">
    <div class="seller-media" data-reveal>${editorialImage(ctx, "client-meeting", "Деловая встреча по документам", { sizes: "(max-width: 820px) calc(100vw - 32px), 46vw" })}<span>Продажа · оценка · встречная покупка</span></div>
    <div data-reveal><p class="eyebrow">Для собственника</p><h2>Продажа — часть следующего решения</h2><p>Подготовим объект, объясним логику оценки и свяжем сроки продажи с покупкой дома или квартиры. Без обещания цены и срока до изучения исходных данных.</p><div class="hero-actions"><a class="button button--primary" href="${ctx.href("sell.html")}">План продажи</a><a class="button button--ghost" href="${ctx.href("valuation.html")}">Начать с оценки</a></div></div>
  </div></section>`;
}

function faqSection() {
  const items = [
    ["Как получить актуальные цены и адреса?", "Оставьте критерии подбора — офис уточнит доступные предложения и характеристики на дату обращения."],
    ["Можно запросить сразу несколько территорий?", "Да. В конструкторе можно оставить географию открытой, а затем сравнить Шахты, Каменоломни, Новошахтинск, Аюту и Красный Сулин по вашим критериям."],
    ["Агентство строит дома?", "Нет. Офис помогает подобрать готовый дом, предложение от застройщика, участок и сценарий строительства, а также проверить документы и сопроводить сделку."],
    ["Что достаточно указать для первого подбора?", "Тип недвижимости, территорию и бюджет. Площадь, комнаты и параметры участка можно уточнить сразу или во время разговора."],
    ["С какими типами недвижимости работает офис?", "С квартирами, домами, новостройками, участками, коммерческой недвижимостью, гаражами и парковочными местами — для покупки, продажи или предварительной оценки."],
    ["Можно связать продажу своей недвижимости со следующей покупкой?", "Можно предварительно разобрать последовательность. Конкретный порядок определяется после изучения объектов, участников и условий."]
  ];
  return `<section class="section faq-section"><div class="container faq-layout"><div><p class="eyebrow">Коротко о главном</p><h2>Ответы до первого звонка</h2><p>Если вопрос зависит от конкретного объекта или документов, честный ответ появится после уточнения данных.</p></div><div class="faq-list">${items.map(([question, answer], index) => `<details${index === 0 ? " open" : ""}><summary>${esc(question)}<span aria-hidden="true">+</span></summary><p>${esc(answer)}</p></details>`).join("")}</div></div></section>`;
}

function catalogSection(ctx, section) {
  const showcaseTypes = section.showcaseTypes || [];
  const items = (ctx.showcase || []).filter((item) => !showcaseTypes.length || showcaseTypes.includes(item.category));
  const realListings = cityInventory(visibleListings(ctx).filter((item) => !showcaseTypes.length || showcaseTypes.includes(listingCategory(item))));
  const group = item => item.location === "shakhty" ? "Шахты" : !item.location || item.location === "unspecified" ? "Без указания населённого пункта" : "Другие территории";
  const cards = realListings.map((item, index) => {
    const heading = index && group(item) !== group(realListings[index - 1])
      ? `<h3 class="inventory-divider">${group(item)}</h3>` : "";
    return heading + listingCard(ctx, item, { filterable: true });
  }).join("");
  const defaultType = ({
    "apartment-secondary": "apartment",
    "apartment-newbuild": "apartment",
    "new-house": "house",
    "builder-house": "house",
    "secondary-house": "house",
    land: "land",
    commercial: "commercial",
    "garage-parking": "garage-parking"
  })[showcaseTypes[0]] || "";
  const defaultMarket = showcaseTypes.some((type) => ["apartment-secondary", "secondary-house"].includes(type)) ? "secondary" : (showcaseTypes.some((type) => ["apartment-newbuild", "new-house", "builder-house"].includes(type)) ? "primary" : "");
  const anchor = section.anchor ? ` id="${esc(section.anchor)}"` : "";
  const listingResult = realListings.length ? `<div${anchor} data-product-catalog="inventory"><form class="product-filters inventory-filters" data-product-filters role="search"><label><span>Район или адрес</span><input type="search" name="query" placeholder="Например, центр, Майский или Артём"></label><label><span>Территория</span><select name="city"><option value="">Все территории</option>${[...new Set(realListings.map((item) => item.location))].map((slug) => `<option value="${esc(slug)}">${esc(catalogLocationName(ctx, slug))}</option>`).join("")}</select></label>${(defaultType === "apartment" || !showcaseTypes.length) ? `<label><span>Комнатность</span><select name="rooms"><option value="">Любая</option><option value="0">Студия</option><option value="1">1 комната</option><option value="2">2 комнаты</option><option value="3plus">3 и более</option></select></label>` : ""}<label><span>Подборка</span><select name="scenario"><option value="">Все предложения</option>${catalogScenarios(realListings).map(s => `<option value="${s.key}">${s.label}</option>`).join("")}</select></label><label><span>Тип недвижимости</span><select name="type"><option value="">Все типы</option>${Object.entries(SEARCH_CATEGORIES).filter(([key]) => key !== "all").map(([key, label]) => `<option value="${key}">${label}</option>`).join("")}</select></label><label><span>Быстрый поиск</span><select name="quick"><option value="">Все варианты</option>${QUICK_FILTERS.map(f => `<option value="${f.key}">${f.label}</option>`).join("")}</select></label><label><span>Район на карте</span><select name="district"><option value="">Все районы</option>${catalogDistricts.map(d => `<option value="${d.key}">${esc(d.name)}</option>`).join("")}</select></label><label><span>Цена до, ₽</span><input type="number" name="priceMax" min="0" step="1" inputmode="numeric"></label><button class="button button--ghost" type="reset">Сбросить</button></form><p class="catalog-count">В каталоге: <strong data-product-count>${realListings.length}</strong> объектов. Выберите вариант и договоритесь о просмотре.</p><div class="listing-grid" id="offers" data-reveal-group>${cards}</div><a class="inventory-request text-link" data-type="${defaultType}" data-places="${esc(JSON.stringify(catalogPlaces(ctx)))}" href="#lead-form-section">Получить индивидуальную подборку</a><p data-product-empty hidden>По выбранным фильтрам предложений нет. <a href="#lead-form-section">Что обязательно должно быть в новом жилье?</a> Укажите бюджет, район и одно условие, без которого вариант не подойдёт. Например, спальня на первом этаже или дорога до работы без машины.</p></div>` : `<div${anchor} class="catalog-honesty"><span aria-hidden="true">↗</span><div><h3>${esc(section.emptyTitle)}</h3><p>${esc(section.emptyText)}</p></div></div>`;
  return `<section class="section section--stone"><div class="container">
    ${sectionHeading(section)}${scenarioTiles(realListings)}
    <div class="catalog-shell">
      ${requestBuilder(ctx, { defaultType, defaultMarket, compact: true })}
      ${listingResult}
      <div class="catalog-directions"><p class="eyebrow">${realListings.length ? "Другие направления" : "Направления подбора"}</p></div>
      ${showcaseGrid(ctx, items)}
      <div class="catalog-followup"><p>Расскажите о приоритетах — офис уточнит актуальные варианты и предложит следующий шаг.</p><a class="button button--primary" href="#lead-form-section" data-lead-category="${esc(showcaseTypes[0] || defaultType)}">${esc(section.cta)}</a></div>
    </div>
  </div></section>`;
}

const locationMedia = {
  shakhty: { card: "regional-apartment-street", hero: "regional-apartment-street", cardAlt: "Городская улица с многоквартирными домами", heroAlt: "Городская жилая улица с многоквартирными домами" },
  kamenolomni: { card: "kamenolomni-entry-sign", hero: "kamenolomni-entry-sign", cardAlt: "Въездная стела с надписью «Каменоломни»", heroAlt: "Въездная стела с надписью «Каменоломни»" },
  novoshakhtinsk: { card: "novoshakhtinsk-entry-sign", hero: "novoshakhtinsk-entry-sign", cardAlt: "Въездная стела с надписью «Новошахтинск»", heroAlt: "Въездная стела с надписью «Новошахтинск»" },
  ayutinskiy: { card: "ayuta-entry-sign", hero: "ayuta-railway-station", cardAlt: "Въездная стела с надписью «Аюта»", heroAlt: "Железнодорожная станция со стелой «Аюта»" },
  "krasnyy-sulin": { card: "krasny-sulin-entry-sign", hero: "krasny-sulin-entry-sign", cardAlt: "Въездная стела с надписью «Красный Сулин»", heroAlt: "Въездная стела с надписью «Красный Сулин»" }
};

function darkHouseCta(ctx) {
  return `<section class="section house-dark-cta"><div class="container"><div class="house-dark-cta__card">${editorialImage(ctx, "house-dark-cta", "Современный дом в вечернем освещении", { className: "house-dark-cta__media", sizes: "(max-width: 820px) calc(100vw - 32px), 70vw" })}<div class="house-dark-cta__copy"><p class="eyebrow">Консультация по дому</p><h2>Соберём критерии до просмотра</h2><p>Разберём готовность, участок, инженерные системы и документы.</p><a class="button button--primary" href="${ctx.href("construction.html#lead-form-section")}">Обсудить задачу</a></div></div></div></section>`;
}

function locationCards(ctx, detailed = false) {
  return `<div class="location-grid${detailed ? " location-grid--detailed" : ""}" data-reveal-group>${ctx.locations.map((location, index) => `<a class="location-card" href="${ctx.href(`locations/${location.slug}.html`)}" data-location="${esc(location.slug)}" data-reveal>
    <div class="location-card__media">${editorialImage(ctx, locationMedia[location.slug].card, locationMedia[location.slug].cardAlt, { sizes: detailed ? "(max-width: 820px) calc(100vw - 32px), 47vw" : "(max-width: 820px) calc(100vw - 32px), 22vw" })}<span class="location-card__index">${String(index + 1).padStart(2, "0")}</span></div>
    <div class="location-card__body"><h${detailed ? "2" : "3"}>${esc(location.name)}</h${detailed ? "2" : "3"}><p>${esc(detailed ? location.context : location.administrativeName)}</p><strong>${esc(detailed ? location.kicker : "Подобрать в этой территории")} ↗</strong></div>
  </a>`).join("")}</div>`;
}

function locationsSection(ctx, section) {
  return `<section class="section location-section"><div class="container">${sectionHeading(section)}${locationCards(ctx)}</div></section>`;
}

function processSection(section) {
  return `<section class="section section--stone"><div class="container">${sectionHeading(section)}<ol class="process-line" data-reveal-group>${section.items.map((item, index) => `<li data-reveal><span>${String(index + 1).padStart(2, "0")}</span><div><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></div></li>`).join("")}</ol></div></section>`;
}

function splitSection(ctx, section) {
  return `<section class="section"><div class="container">${sectionHeading(section)}<div class="split-cards"><article class="split-card split-card--sage"><h3>${esc(section.left.title)}</h3><p>${esc(section.left.text)}</p><a class="text-link" href="${ctx.href(section.left.href)}">${esc(section.left.label)} ↗</a></article><article class="split-card"><h3>${esc(section.right.title)}</h3><p>${esc(section.right.text)}</p><a class="text-link" href="${ctx.href(section.right.href)}">${esc(section.right.label)} ↗</a></article></div></div></section>`;
}

function mortgageSection(ctx, { home = false } = {}) {
  return `<section class="section section--ink" id="mortgage-calculator"${home ? ' data-home-section="mortgage"' : ""}><div class="container mortgage-layout">
    <div class="mortgage-layout__intro"><div><p class="eyebrow">Ориентировочный расчёт</p><h2>Введите свои условия</h2><p>Введите ставку из выбранного предложения банка. Обсудим с агентом платёж, страхование и сопутствующие расходы, чтобы связать финансирование с бюджетом покупки.</p></div>${editorialImage(ctx, "mortgage-housing", "Современный жилой комплекс", { className: "mortgage-layout__media", sizes: "(max-width: 820px) calc(100vw - 32px), 34vw" })}</div>
    <form class="mortgage-calculator" data-mortgage-calculator data-page-type="${home ? "home" : "mortgage"}">
      <label>Стоимость объекта, ₽<input name="price" type="number" min="100000" step="50000" value="5000000" inputmode="numeric"></label>
      <label>Первоначальный взнос, ₽<input name="downPayment" type="number" min="0" step="50000" value="1000000" inputmode="numeric"></label>
      <label>Ставка, % годовых<input name="rate" type="number" min="0.01" max="100" step="0.01" placeholder="Введите актуальную ставку" inputmode="decimal" required></label>
      <label>Срок, лет<input name="term" type="number" min="1" max="40" step="1" value="20" inputmode="numeric"></label>
      <div class="mortgage-result" aria-live="polite"><span>Ориентировочный платёж</span><strong data-mortgage-result data-state="empty">Укажите ставку — посчитаем платёж</strong><small>Рассчитайте платёж по своим параметрам покупки.</small></div>
    </form>
  </div></section>`;
}

function sectionHeading(section) {
  return `<div class="section-heading" data-reveal><div><p class="eyebrow">${esc(section.kicker || "")}</p><h2>${esc(section.title || "")}</h2></div>${section.intro ? `<p>${esc(section.intro)}</p>` : ""}</div>`;
}

function renderSection(ctx, section) {
  if (section.kind === "official-media") return `<section class="section catalog-gallery" data-official-media><div class="container"><h2>${esc(section.title)}</h2><div class="catalog-gallery__grid"><figure class="is-wide"><a class="catalog-gallery__photo-link" href="${ctx.href(section.image.srcset.at(-1).src)}" target="_blank" rel="noopener noreferrer">${catalogPicture(ctx, section.image, { sizes: "(max-width: 820px) calc(100vw - 32px), (max-width: 1304px) calc(100vw - 64px), 1240px" })}</a><figcaption>${esc(section.description)}. ${esc(section.caption)}</figcaption></figure></div></div></section>`;
  if (section.kind === "listing-selection") return listingSelection(ctx, section, listingCard);
  if (section.kind === "faq") return contentFaq(ctx, section);
  if (section.kind === "local-newbuilds") return localComplexesSection(ctx, section);
  if (section.kind === "editorial") return editorialSection(ctx, section);
  if (section.kind === "cards") return cardsSection(ctx, section);
  if (section.kind === "criteria") return criteriaSection(section);
  if (section.kind === "catalog") return catalogSection(ctx, section);
  if (section.kind === "locations") return locationsSection(ctx, section);
  if (section.kind === "process") return processSection(section);
  if (section.kind === "split") return splitSection(ctx, section);
  if (section.kind === "mortgage") return mortgageSection(ctx);
  return "";
}

function expertLink(ctx, form) {
  const construction = ["house-builder", "house-new"].includes(form.type);
  if (!construction && !["land", "house"].includes(form.propertyType || form.type)) return "";
  const person = ctx.team.find(p => p.id === (construction ? "roman-roslyakov" : "olga-chernenko"));
  if (!person?.image) return "";
  return `<a class="expert-link" href="${ctx.href("team/" + person.id + ".html")}">${personPicture(ctx, person, "56px")}<span>${construction ? "Что входит в стоимость строительства? Обсудить со специалистом" : "Есть вопрос о границах участка? Обсудить с кадастровым инженером"}</span></a>`;
}

function leadForm(ctx, form = {}) {
  const catalog = form.catalog;
  const submit = form.submit || (form.goal === "valuation" ? "Запросить оценку" : form.goal === "buy" && form.type !== "house-builder" ? "Запросить подборку" : "Заказать звонок");
  const directPhone = form.phone || ctx.site.phone;
  const directPhoneHref = form.phoneHref || ctx.site.phoneHref;
  const directEmail = form.email === false ? null : form.email || ctx.site.email;
  const directSocials = form.socials === false ? "" : socialLinks(ctx);
  const directPhoneMarkup = form.phoneMarkup || `<a href="${esc(directPhoneHref)}" data-analytics="phone_click">${esc(directPhone)}</a>`;
  if (!ctx.site.web3formsAccessKey) return `<section class="lead-section" id="lead-form-section"><div class="container lead-layout"><div><p class="eyebrow">${esc(form.kicker || "Связаться с офисом")}</p><h2>${esc(form.title || "Обсудить задачу")}</h2><p>${esc(form.text || nextStep)}</p></div><div class="direct-contact">${directPhoneMarkup}${directEmail ? `<a href="mailto:${esc(directEmail)}" data-analytics="email_click">${esc(directEmail)}</a>` : ""}${directSocials}</div></div></section>`;
  const goals = [["buy", "Купить"], ["sell", "Продать"], ["valuation", "Предварительно оценить"], ["consultation", "Обсудить другую задачу"]];
  const locationOptions = (form.territories || ctx.locations.map(location => location.name)).map(name => `<option value="${esc(name)}"${name === form.territory ? " selected" : ""}>${esc(name)}</option>`).join("");
  const defaultGoal = form.goal || ({ sell: "sell", valuation: "valuation" })[form.type] || "consultation";
  const defaultPropertyType = form.propertyType || ({ apartment: "apartment", "apartment-secondary": "apartment", "apartment-newbuild": "apartment", house: "house", "house-new": "house", "house-secondary": "house", "house-builder": "house", land: "land", commercial: "commercial", "garage-parking": "garage-parking" })[form.type] || "";
  return `<section class="lead-section" id="lead-form-section"><div class="container lead-layout">
    <div><p class="eyebrow">${esc(form.kicker || "Короткий первый шаг")}</p><h2>${esc(form.title || "Обсудить задачу")}</h2><p>${esc(form.text || nextStep)}</p>${expertLink(ctx, form)}<div class="direct-contact"><span>Можно также связаться напрямую.</span>${directPhoneMarkup}${directEmail ? `<a href="mailto:${esc(directEmail)}" data-analytics="email_click">${esc(directEmail)}</a>` : ""}</div></div>
    <form class="lead-form" data-lead-form data-lead-compact${catalog ? ' id="catalog-alert" data-catalog-alert' : ""}${form.guideTopic ? " data-guide-topic" : ""} data-source-cta="${esc(form.sourceCta || form.title || submit)}" data-origin-page="${esc(form.originPage || "")}"${form.territory ? ` data-default-territory="${esc(form.territory)}"` : ""} method="post" novalidate>
    <p data-lead-fallback><a class="text-link" href="${ctx.site.phoneHref}">Позвонить в офис</a></p>
    <fieldset data-lead-fields disabled>
      <div class="honeypot" aria-hidden="true"><label>Не заполняйте<input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off"></label></div>
      <input type="hidden" name="service" value="${esc(form.type || "service")}">
      ${form.guideTopic ? `<input type="hidden" name="guide_topic" value="${esc(form.guideTopic)}">` : ""}
      <label class="lead-phone">Телефон<input name="phone" type="tel" autocomplete="tel" inputmode="tel" required placeholder="+7 999 123-45-67"></label>
      <details class="wishes"><summary>Уточнить пожелания</summary>
      <label>Имя<input name="name" type="text" autocomplete="name" placeholder="Как к вам обращаться"></label>
      <label>Цель обращения<select name="goal">${goals.map(([value, label]) => `<option value="${value}"${value === defaultGoal ? " selected" : ""}>${label}</option>`).join("")}</select></label>
      <label>Тип недвижимости<select name="property_type"><option value="">Выберите тип</option>${requestTypes.map(([value, label]) => `<option value="${value}"${value === defaultPropertyType ? " selected" : ""}>${label}</option>`).join("")}</select></label>
      <label data-lead-market>Рынок<select name="market"><option value="">Не определено</option><option value="secondary"${form.market === "secondary" ? " selected" : ""}>Вторичный</option><option value="primary"${form.market === "primary" ? " selected" : ""}>Первичный / новый объект</option></select></label>
      <label>Территория<select name="territory"><option value="">Несколько территорий</option>${locationOptions}${catalog ? catalogDistricts.map(d => `<option data-key="${d.key}">${esc(d.name)}</option>`).join("") : ""}</select></label>
      ${catalog ? `<label>Бюджет до, ₽<input name="notify_budget" type="number" min="1" step="1" inputmode="numeric"></label>` : ""}
      <label class="lead-form__message">Комментарий <span>необязательно</span><textarea name="message" rows="4" placeholder="${esc(form.placeholder || "Бюджет, площадь, комнаты или ваша ситуация")}"></textarea></label></details>
      ${formConsent(ctx)}
      <p class="form-status" data-form-status role="status" hidden></p>
      <button class="button button--primary" type="submit">${esc(submit)}</button>
      <p class="form-note">Не отправляйте паспортные, банковские и иные чувствительные сведения.</p>
    </fieldset>
    </form>
  </div></section>`;
}

function schemaFor(ctx, page, breadcrumbsItems) {
  const organization = {
    "@type": "RealEstateAgent",
    name: ctx.site.displayName,
    telephone: ctx.site.phone,
    email: ctx.site.email,
    sameAs: [...Object.values(ctx.site.socials || {}), ctx.site.maps?.yandex.url, ctx.site.maps?.twoGis.url].filter(Boolean),
    address: { "@type": "PostalAddress", addressLocality: "Шахты", streetAddress: "ул. Маяковского 18А", addressRegion: "Ростовская область", addressCountry: "RU" },
    areaServed: ctx.site.serviceAreas.map((name) => ({ "@type": "Place", name }))
  };
  organization["@id"] = `${ctx.absolute("")}#organization`;
  organization.url = ctx.absolute("");
  if (ctx.site.maps?.geo) organization.geo = { "@type": "GeoCoordinates", ...ctx.site.maps.geo };
  if (ctx.site.officeHours?.days?.length) organization.openingHoursSpecification = { "@type": "OpeningHoursSpecification", dayOfWeek: ctx.site.officeHours.days, opens: ctx.site.officeHours.opens, closes: ctx.site.officeHours.closes };
  const nodes = [organization];
  if (page.pageType === "person") {
    const member = page.person || ctx.team.find((item) => item.id === "maria-voronina");
    const person = { "@type": "Person", name: member?.name || ctx.site.owner.name, jobTitle: member?.role || ctx.site.owner.role, telephone: member?.phone || ctx.site.phone, ...(member?.email ? { email: member.email } : {}), worksFor: { "@id": organization["@id"] } };
    if (member?.id === "maria-voronina") person.sameAs = Object.values(ctx.site.socials || {});
    person["@id"] = `${ctx.absolute(`team/${member?.slug || "maria-voronina"}.html`)}#person`;
    nodes.push(person);
  } else if (page.pageType === "guide") {
    const article = { "@type": "Article", headline: page.h1 || page.title, description: page.description, datePublished: page.publishedAt, dateModified: page.updatedAt };
    article.url = ctx.absolute(page.path); article.publisher = { "@id": organization["@id"] };
    if (page.author) article.author = { "@type": "Organization", name: page.author };
    nodes.push(article);
  } else if (page.pageType === "listing" && page.listing?.verifiedAt && page.listing?.verifiedBy) {
    const listingType = page.listing.type.startsWith("apartment") || page.listing.type === "apartment" ? "Apartment" : ["land", "commercial"].includes(page.listing.type) ? "Place" : "House";
    const locality=page.listing.location === "unspecified" ? "" : catalogLocationName(ctx, page.listing.location);
    const property={ "@type": listingType, '@id':ctx.absolute(page.path)+'#property', name: page.listing.title, description: page.listing.description, address: { "@type": "PostalAddress", ...(page.listing.address?{streetAddress:page.listing.address}:{}), ...(locality?{addressLocality:locality}:{}), addressRegion: "Ростовская область", addressCountry: "RU" }, image: [page.listing.image, ...(page.listing.gallery || [])].filter((image) => image?.src).map((image) => ctx.absolute(image.src)) };
    if(Number.isFinite(page.listing.area)&&listingType!=='Place')property.floorSize={'@type':'QuantitativeValue',value:page.listing.area,unitCode:'MTK'};
    if(Number.isInteger(page.listing.rooms)&&listingType!=='Place')property.numberOfRooms=page.listing.rooms;
    const offer = { "@type": "Offer", ...(Number.isFinite(page.listing.price)?{price:page.listing.price,priceCurrency:'RUB'}:{}), availability: page.listing.status === "available" ? "https://schema.org/InStock" : "https://schema.org/SoldOut", itemOffered: property };
    offer.url = ctx.absolute(page.path);
    nodes.push(offer);
    nodes.push({'@type':'RealEstateListing','@id':ctx.absolute(page.path)+'#listing',url:ctx.absolute(page.path),name:page.listing.title,description:page.listing.description,...(page.listing.pageUpdatedAt?{dateModified:page.listing.pageUpdatedAt}:{}),mainEntity:{'@id':property['@id']},offers:{'@id':ctx.absolute(page.path)+'#offer'}});
    offer['@id']=ctx.absolute(page.path)+'#offer';
  } else if (["construction", "construction-catalog", "construction-project", "newbuild-catalog", "newbuild", "service", "mortgage", "catalog", "location"].includes(page.pageType)) {
    const serviceAreas = page.pageType === "newbuild" ? [page.serviceCity] : ctx.site.serviceAreas;
    const service = { "@type": "Service", name: page.serviceName ?? page.h1, description: page.description, areaServed: serviceAreas.map((name) => ({ "@type": "Place", name })), provider: { "@id": organization["@id"] } };
    service.url = ctx.absolute(page.path);
    nodes.push(service);
  }
  if (breadcrumbsItems?.length) {
    nodes.push({ "@type": "BreadcrumbList", itemListElement: breadcrumbsItems.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.label, item: ctx.absolute(item.href ?? page.path) })) });
  }
  return `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": nodes }, (key, value) => typeof value === "string" ? publicCopy(value) : value).replaceAll("<", "\\u003c")}</script>`;
}

function documentHead(ctx, page, breadcrumbsItems) {
  const metaEsc = ['newbuild-catalog','newbuild','newbuild-review','developer','developers'].includes(page.pageType)
    ? value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
    : esc;
  const canonical = ctx.absolute(page.path || "");
  const ogImage = ctx.absolute(page.ogImage || "assets/images/og.png");
  const robots = page.noindex || ["404.html", "thanks.html"].includes(page.path) ? "noindex,follow" : "index,follow";
  return `<meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="${robots}">
  <meta name="description" content="${metaEsc(page.description)}">
  <meta name="theme-color" content="#29383a">
  <link rel="icon" href="${ctx.href("favicon.ico")}" sizes="any">
  <link rel="icon" type="image/svg+xml" href="${ctx.href("assets/icons/favicon.svg")}">
  <link rel="apple-touch-icon" href="${ctx.href("assets/icons/apple-touch-icon.png")}">
  <link rel="manifest" href="${ctx.href("manifest.webmanifest")}">
  <title>${metaEsc(page.title)}</title>
  <link rel="canonical" href="${canonical}">
  ${ctx.site.googleVerification?.meta ? `<meta name="google-site-verification" content="${esc(ctx.site.googleVerification.meta)}">` : ""}
  ${ctx.site.yandexVerification?.meta ? `<meta name="yandex-verification" content="${esc(ctx.site.yandexVerification.meta)}">` : ""}
  <meta property="og:locale" content="ru_RU">
  <meta property="og:type" content="${page.pageType === "guide" ? "article" : "website"}">
  <meta property="og:site_name" content="${esc(ctx.site.displayName)}">
  <meta property="og:title" content="${metaEsc(page.title)}">
  <meta property="og:description" content="${metaEsc(page.description)}">
  <meta property="og:url" content="${canonical}">
  ${ogImage ? `<meta property="og:image" content="${ogImage}">
  <meta property="og:image:width" content="${page.ogWidth || 1536}">
  <meta property="og:image:height" content="${page.ogHeight || 1024}">
  <meta property="og:image:alt" content="${esc(page.ogAlt || "Домиан Шахты — недвижимость в жемчужной, мятной, шалфейной и шампанской палитре")}">` : ""}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${metaEsc(page.title)}">
  <meta name="twitter:description" content="${metaEsc(page.description)}">
  ${ogImage ? `<meta name="twitter:image" content="${ogImage}">` : ""}
   <link rel="stylesheet" href="${ctx.href(`assets/css/site.css?v=${ctx.site.assetVersion}`)}">
  <script src="${ctx.href(`assets/js/site-config.js?v=${ctx.site.assetVersion}`)}" defer></script>
  ${page.tool ? "" : `<script src="${ctx.href(`assets/js/attribution.js?v=${ctx.site.assetVersion}`)}" defer></script>`}
  <script src="${ctx.href(`assets/js/site.js?v=${ctx.site.assetVersion}`)}" defer></script>
  ${page.pageType === "listing" ? `<link rel="stylesheet" href="${ctx.href(`assets/css/listing-pump.css?v=${ctx.site.assetVersion}`)}"><script src="${ctx.href(`assets/js/listing-pump.js?v=${ctx.site.assetVersion}`)}" defer></script>` : ""}
  ${page.tool ? "" : `<script src="${ctx.href(`assets/js/form-handler.js?v=${ctx.site.assetVersion}`)}" defer></script>`}
  ${["listing", "promo"].includes(page.pageType) ? `<link rel="stylesheet" href="${ctx.href(`assets/css/promo.css?v=${ctx.site.assetVersion}`)}">` : ""}
  ${page.pageType === "listing" || page.pageType === "home" || ["houses.html", "apartments.html", "sell.html"].includes(page.path) ? `<script src="${ctx.href(`assets/js/move.js?v=${ctx.site.assetVersion}`)}" defer></script>` : ""}
  ${page.pageType === "listing" ? `<script src="${ctx.href(`assets/js/listing-contact.js?v=${ctx.site.assetVersion}`)}" defer></script>` : ""}
  ${page.pageType === "promo" ? `<script src="${ctx.href(`assets/js/promo.js?v=${ctx.site.assetVersion}`)}" defer></script>` : ""}
  <link rel="stylesheet" href="${ctx.href(`assets/css/property-tools.css?v=${ctx.site.assetVersion}`)}">
  ${["legal", "promo"].includes(page.pageType) ? "" : `<script type="module" src="${ctx.href("assets/winter/season.js")}"></script>`}
  <script type="module" src="${ctx.href(`assets/js/property-tools-entry.js?v=${ctx.site.assetVersion}`)}"></script>
  ${schemaFor(ctx, page, breadcrumbsItems)}`;
}

function mobileContacts(ctx, page) {
  const listing = ctx.currentListing;
  const phone = listing ? phoneControl(ctx, listing, listingAgent(ctx, listing), "mobile_bar").replace("Показать телефон", "Позвонить")
    : `<a href="${esc(page.person?.phoneHref || ctx.site.phoneHref)}" data-analytics="phone_click">Позвонить</a>`;
  const seller = ["sell.html","valuation.html"].includes(page.path) || page.form?.goal === "valuation";
  const label = listing ? "Просмотр" : page.path === "sell.html" ? "Продать" : seller ? "Оценка" : page.path.startsWith("newbuilds") ? "Цены ЖК" : "Подбор";
  const channels = socialLinks(ctx, "bar-channels");
  return `<nav class="mobile-contacts" aria-label="Быстрая связь" hidden>
    <a class="bar-action"${page.path === "sell.html" ? " data-seller-action" : ""} href="${page.pageType === "home" ? "#request" : "#lead-form-section"}" data-lead-label="${esc(page.primaryCta?.label || label)}">${label}</a>
    ${phone}${channels ? `<details class="bar-messengers"><summary>Написать</summary>${channels}</details>` : ""}
  </nav>`;
}

function layout(ctx, page, body, { active = "", breadcrumbs: crumbs = [] } = {}) {
  const shellCtx = page.listing ? { ...ctx, currentListing: page.listing } : ctx;
  return `<!doctype html><html lang="ru"><head>${documentHead(ctx, page, crumbs)}</head><body data-page-type="${esc(page.pageType || "standard")}"${page.listing ? ` data-listing-object-id="${esc(page.listing.id)}"` : ""}>
  <a class="skip-link" href="#main-content">Перейти к содержанию</a>
  ${header(shellCtx, active)}
  ${breadcrumbs(ctx, crumbs)}
  <main id="main-content">${body}</main>
  ${!page.tool && !page.noindex && body.includes('id="lead-form-section"') ? mobileContacts(shellCtx, page) : ""}
  ${comparisonTray(ctx)}
  ${footer(shellCtx)}
  </body></html>`;
}

export function renderPropertyTool(ctx, toolPage) {
  const page = { ...toolPage, pageType: toolPage.tool === "builder" ? "collection-builder" : toolPage.tool };
  return layout(ctx, page, propertyToolBody(ctx, page), { active: page.pageType });
}

function sellerPlan() {
  const cases = [
    ["Продаю, чтобы купить другое жильё", "Сопоставим сроки освобождения двух объектов и посчитаем, сколько нужно доплатить."],
    ["Недвижимость получена в наследство", "Обсудим, какие документы уже есть и что предстоит уточнить до выхода на продажу."],
    ["Есть доли или участвуют дети", "Уточним состав собственников и вопросы, которые нужно разобрать со специалистом до сделки."],
    ["Квартира в залоге", "Обсудим остаток долга и какие условия расчётов нужно уточнить у банка."],
    ["Продаю дом с участком", "Разберём, какие строения входят в продажу и какие вопросы по границам стоит адресовать кадастровому инженеру."]
  ];
  return `<section class="section"><div class="container prose">
    <h2>Как определим цену</h2>
    <p>Посмотрим, с какими домами или квартирами покупатель сравнит ваш объект. Учтём район, состояние, ремонт и срок освобождения. Отдельно обсудим запас для торга и сумму, которая нужна вам после продажи.</p>
    <p>Цены в объявлениях показывают, сколько запрашивают собственники. Итоговая сумма становится известна после переговоров.</p>
    </div></section><section class="section"><div class="container prose"><h2>Что обсудим до начала работы</h2>
    <p>Согласуем, как подготовить объект к показам, где его разместить и кто будет вести переговоры. До заключения договора уточните размер вознаграждения, состав услуг, срок договора и порядок его прекращения. Комиссию, состав услуги и порядок взаимодействия фиксируем в договоре.</p>
    <ol><li>Оценка и план продажи</li><li>Подготовка объявления и показы</li><li>Переговоры и условия расчётов</li><li>Подготовка к сделке и передаче ключей</li></ol>
    <a class="text-link" href="#lead-form-section" data-seller-action>Обсудить продажу</a>
    </div></section><section class="section section--stone"><div class="container prose"><h2>Что важно в вашей ситуации?</h2>
    ${cases.map(([title, text]) => `<label class="seller-case"><input type="checkbox" value="${title}"><span><strong>${title}</strong><br>${text}</span></label>`).join("")}
    <a class="button button--primary" href="#lead-form-section" data-seller-action>Обсудить мою ситуацию</a></div></section>`;
}

export function renderCommercialPage(ctx, page) {
  const catalog = page.sections.some(s => s.kind === "catalog");
  const seller = page.slug === "sell";
  const valuation = page.slug === "valuation";
  page = { ...page };
  if (seller) page.factLinks = [["Продать квартиру", "sell.html?owner=apartment#lead-form-section"], ["Продать дом", "sell.html?owner=house#lead-form-section"], ["Оценить недвижимость", "valuation.html"]];
  if (["houses", "apartments"].includes(page.slug)) {
    const flat = page.slug === "apartments";
    page.secondaryCta = { ...page.secondaryCta, href: flat ? "sell.html?owner=apartment#lead-form-section" : "sell.html?owner=house#lead-form-section" };
    if (flat) {
      page.sections = page.sections.map(section => section.kind === "catalog" ? { ...section, anchor: "catalog-results" } : section);
      const inventory = visibleListings(ctx).filter(item => item.location === "shakhty" && categoryForListing(item) === "apartments");
      const links = [];
      if (inventory.some(item => districtFor(item) === "center")) links.push(["В центре", "kvartiry-v-centre-shakhty.html"]);
      if (inventory.some(item => item.rooms === 1)) links.push(["Однокомнатные", "apartments.html?rooms=1&city=shakhty#catalog-results"]);
      if (inventory.some(item => item.rooms === 2)) links.push(["Двухкомнатные", "apartments.html?rooms=2&city=shakhty#catalog-results"]);
      if (inventory.some(item => quickKeys(item).includes("individual"))) links.push(["С индивидуальным отоплением", "apartments.html?quick=individual&city=shakhty#catalog-results"]);
      if (links.length) page.factLinks = links;
    }
  }
  const form = { ...page.form, catalog };
  if (["houses", "apartments", "lands"].includes(page.slug)) {
    const city = visibleListings(ctx).filter(item => item.location === "shakhty" && categoryForListing(item) === page.slug);
    const prices = city.map(item => item.price).filter(price => Number.isFinite(price) && price > 0);
    if (city.length) {
      const range = prices.length ? " от " + formatPrice(Math.min(...prices)) +
        (Math.min(...prices) !== Math.max(...prices) ? " до " + formatPrice(Math.max(...prices)) : "") : "";
      const noun = new Intl.PluralRules("ru").select(city.length);
      const unit = { one: "предложение", few: "предложения" }[noun] || "предложений";
      page.lead = `В Шахтах · ${city.length} ${unit}${range}. `;
      page.inventoryLink = `<a class="text-link" href="#offers">Смотреть ${{ houses: "дома", apartments: "квартиры", lands: "участки" }[page.slug]} ↓</a>`;
    }
  }
  if (catalog) {
    form.goal = "buy";
    form.sourceCta = "Подобрать по моим условиям";
    form.text = nextStep;
    page.primaryCta = { label: form.sourceCta, href: "#lead-form-section" };
  } else if (seller || valuation) {
    if (seller) Object.assign(page, {
      primaryCta: { label: "Обсудить продажу", href: "#lead-form-section" },
      secondaryCta: { label: "Рассчитать доплату за новое жильё", href: "#move" }
    });
    const intent = seller ? "sell" : "valuation";
    Object.assign(form, { type: intent, goal: intent, sourceCta: page.primaryCta.label,
      submit: seller ? "Обсудить продажу" : "Запросить оценку",
      title: seller ? "Обсудить продажу" : "Оценить мою недвижимость", text: seller ? "Оставьте телефон. Для первого разговора достаточно знать район, тип объекта и его состояние. Точный адрес и документы пока не нужны" : "Оставьте телефон. Агент объяснит, с какими предложениями сравнить объект и что повлияет на стартовую цену." });
  } else if (["service", "cadastre", "mortgage"].includes(form.type)) {
    const key = page.primaryCta.href === "#lead-form-section" ? "primaryCta" : "secondaryCta";
    page[key] = { label: "Обсудить с агентом", href: "#lead-form-section" };
    Object.assign(form, { goal: "consultation", text: nextStep, sourceCta: form.sourceCta || page[key].label });
  }
  const crumbs = [{ label: "Главная", href: "" }, { label: page.h1, href: page.path }];
  const body = `${hero(ctx, page)}${decisionLinks(ctx, page.path)}${seller ? sellerPlan() + movePanel(ctx, esc) : ""}${seller ? "" : page.sections.map((section) => renderSection(ctx, section)).join("")}${page.slug === "services" ? pricingSection(ctx) : ""}${page.slug === "construction" ? darkHouseCta(ctx) : ""}${leadForm(ctx, form)}`;
  const active = page.slug;
  return layout(ctx, page, body, { active, breadcrumbs: crumbs });
}

export function renderHome(ctx, guides) {
  const page = { path: "", pageType: "home", title: "Агентство недвижимости Домиан в Шахтах — ул. Маяковского 18А", description: "Покупка, продажа и предварительная оценка квартир, домов, новостроек, участков, коммерческой недвижимости, гаражей и парковочных мест в Шахтах и рядом.", eyebrow: "Домиан · офис на Маяковского, 18А", h1: "Недвижимость в Шахтах", lead: "Покупаете жильё? Сравним, сколько останется на ремонт и переезд. Продаёте? Подберём похожие предложения и обсудим цену старта.", primaryCta: { label: "Получить индивидуальную подборку", href: "#request" }, secondaryCta: { label: "Смотреть объекты", href: "#hot-offers" }, tertiaryCta: { label: "Продать недвижимость", href: "sell.html" }, geoLinks: true };
  const body = [
    hero(ctx, page), homeQuickSearch(ctx), homeNewest(ctx, listingCard), homeFeaturedNewbuilds(ctx),
    homeBuyerPaths(ctx), homeFeaturedConstruction(ctx), homeSpecials(ctx, listingCard, newbuildCard),
    officeLinksSection(ctx, { home: true }), homeServices(ctx), homeProcess(), homeRules(),
    homeOfficeSection(ctx), teamLifeSection(ctx, { limit: 3, teaser: true }), homePending(ctx),
    homeSellerSection(ctx), homeLocationsSection(ctx), homeExpertiseSection(ctx, guides), homeFaq(ctx), homeRequestSection(ctx)
  ].join("");
  return layout(ctx, page, body, { active: "" });
}

function newbuildPath(item) {
  return `newbuilds/${item.slug}.html`;
}

function constructionProjectPath(item) {
  return `construction/projects/${item.slug}.html`;
}

function completenessMeta(item) {
  const state = item.completeness?.state || "needs_review";
  if (state === "complete") return { label: "Проверено", className: "is-complete" };
  if (state === "partial") return { label: "Частично проверено", className: "is-partial" };
  return { label: "Актуализируется", className: "is-review" };
}

function newbuildStatusGroup(item) {
  const value = `${item.status || ""} ${item.deadline || ""}`.toLocaleLowerCase("ru-RU");
  if (/сдан|заверш|введ[её]н/u.test(value)) return "ready";
  if (/строит|возвод|очеред|квартал/u.test(value)) return "building";
  return "clarify";
}

function newbuildPrice(item) {
  if (item.price?.verified === true && Number.isFinite(item.price.value)) {
    return `<strong class="product-card__price">${item.price.type === "minimum_total" ? "от " : ""}${formatPrice(item.price.value)}</strong><small>Актуальная цена на дату проверки</small>`;
  }
  return `<strong class="product-card__price product-card__price--request">Цена по запросу</strong><small>Обсудите цену и варианты покупки с агентом</small>`;
}

function areaRange(item) {
  const min = Number.isFinite(item.areas?.min) ? `${String(item.areas.min).replace(".", ",")} м²` : "";
  const max = Number.isFinite(item.areas?.max) ? `${String(item.areas.max).replace(".", ",")} м²` : "";
  if (min && max) return `${min}–${max}`;
  if (min) return `от ${min}`;
  if (max) return `до ${max}`;
  return "Уточняется";
}

function newbuildCard(ctx, item) { return renderRegionalCard(ctx, item, regionalApi(), {compact:true}); }

const regionalApi = () => ({ hero: (ctx, page) => hero(ctx, page) + decisionLinks(ctx, page.path), layout, leadForm, catalogPicture });
export function renderNewbuilds(ctx) { return renderRegionalNewbuilds(ctx, regionalApi()); }
export function renderNewbuild(ctx, item) { return renderRegionalNewbuild(ctx, item, regionalApi()); }
export function renderDeveloper(ctx, item = null) { return renderDevelopers(ctx, regionalApi(), item); }

function constructionPrice(item) {
  if (!Number.isFinite(item.price)) return { value: "Расчёт по запросу", note: "Стоимость зависит от участка, проекта и комплектации" };
  if (item.priceStatus === "partner-outdated") return { value: `от ${formatPrice(item.price)}`, note: item.priceDate ? `Ориентир на ${item.priceDate}; актуальную смету нужно подтвердить` : "Предварительный ориентир; актуальную смету нужно подтвердить" };
  return { value: `от ${formatPrice(item.price)}`, note: item.priceDate ? `Комплектация «${item.pricePackage || "уточняется"}» · ориентир на ${item.priceDate}` : `Комплектация «${item.pricePackage || "уточняется"}» · нужна актуализация` };
}

// Archived finance terms remain in source data. Only visitor-entered rates
// produce payment amounts in the public UI.
function constructionMonthlyPayment() { return ""; }

function constructionCard(ctx, item) {
  const price = constructionPrice(item);
  const payment = constructionMonthlyPayment(item);
  const projectType = item.projectType === "individual" ? "Индивидуальный проект" : "Типовой проект";
  const search = [item.title, projectType, item.material, item.area, item.floors].filter(Boolean).join(" ").toLocaleLowerCase("ru-RU");
  const mainImage = { ...item.mainImage, alt: `${item.title}: ${item.imageKind || "изображение дома"}` };
  return `<article class="product-card construction-product-card" data-product-card data-area="${Number(item.area) || ""}" data-floors="${Number(item.floors) || ""}" data-search="${esc(search)}"><a class="product-card__media" href="${ctx.href(constructionProjectPath(item))}">${catalogPicture(ctx, mainImage, { sizes: "(max-width: 760px) calc(100vw - 32px), 31vw", fit: item.builderId === "partner-selection" ? "contain" : "cover" })}<span class="product-quality is-project">${item.projectType === "individual" ? "Индивидуальный" : "Типовой"}</span></a><div class="product-card__body"><p class="product-card__eyebrow">${esc(projectType)}</p><h3><a href="${ctx.href(constructionProjectPath(item))}">${esc(item.title)}</a></h3><div class="product-card__price-row"><strong class="product-card__price">${esc(price.value)}</strong>${payment ? `<span class="product-card__payment">${esc(payment)}</span>` : ""}<small>${esc(price.note)}</small></div><dl class="product-card__facts"><div><dt>Площадь</dt><dd>${esc(String(item.area).replace(".", ","))} м²</dd></div><div><dt>Этажи</dt><dd>${esc(item.floors || "Уточняется")}</dd></div><div><dt>Спальни</dt><dd>${esc(item.bedrooms || "Уточняется")}</dd></div></dl><a class="product-card__cta" href="${ctx.href(constructionProjectPath(item))}">Смотреть проект <span aria-hidden="true">↗</span></a></div></article>`;
}

function catalogMediaWidth(media) {
  return Math.max(Number(media?.width) || 0, ...(media?.srcset || []).map((variant) => Number(variant.width) || 0));
}

function selectFeaturedNewbuilds(items, limit = 6) {
  const ranked = items
    .filter((item) => isPublishedNewbuild(item) && item.completeness?.state === "complete")
    .map((item) => ({ item, score: (item.price?.verified === true ? 14 : 0) + (catalogMediaWidth(item.cover) >= 960 ? 7 : 0) + [item.city, item.district, item.developer, item.status, item.deadline, item.areas?.min, item.areas?.max].filter((value) => value !== null && value !== undefined && value !== "" && value !== "Уточняется").length + Math.min(item.images?.length || 0, 4) }))
    .sort((left, right) => right.score - left.score || left.item.title.localeCompare(right.item.title, "ru"));
  const selected = [];
  const developers = new Set();
  for (const entry of ranked) {
    if (entry.item.developer && !developers.has(entry.item.developer)) {
      selected.push(entry.item);
      developers.add(entry.item.developer);
      if (selected.length === limit) return selected;
    }
  }
  for (const entry of ranked) {
    if (!selected.includes(entry.item)) selected.push(entry.item);
    if (selected.length === limit) break;
  }
  return selected;
}

function homeNewbuildCard(ctx, item) {
  const location = [item.city, item.district].filter(Boolean).join(" · ");
  const status = item.deadline && item.deadline !== "Уточняется" ? item.deadline : item.status;
  const price = item.price?.verified === true && Number.isFinite(item.price.value)
    ? `${item.price.type === "minimum_total" ? "от " : ""}${formatPrice(item.price.value)}`
    : "Цена по запросу";
  return `<article class="home-catalog-card" data-home-newbuild="${esc(item.slug)}"><a class="home-catalog-card__media" href="${ctx.href(newbuildPath(item))}">${catalogPicture(ctx, item.cover, { sizes: "(max-width: 620px) calc(100vw - 32px), (max-width: 1024px) 46vw, 30vw" })}</a><div class="home-catalog-card__body"><p class="home-catalog-card__location">${esc(location || "Расположение — уточните у агента")}</p><h3><a href="${ctx.href(newbuildPath(item))}">${esc(item.title)}</a></h3><dl><div><dt>Застройщик</dt><dd>${esc(item.developer || "Уточняется")}</dd></div><div><dt>Статус / срок</dt><dd>${esc(status || "Уточняется")}</dd></div></dl><strong class="home-catalog-card__price">${esc(price)}</strong><a class="home-catalog-card__cta" href="${ctx.href(newbuildPath(item))}">Подробнее <span aria-hidden="true">↗</span></a></div></article>`;
}

function homeFeaturedNewbuilds(ctx) {
  const slug = "aleksandrovskiy-park";
  const local = (ctx.localComplexes || []).find(item => item.slug === slug && item.publish === true && item.officeSells === true);
  const media = ctx.pages.find(page => page.slug === "zhk-" + slug)?.sections.find(section => section.kind === "official-media");
  return `<section class="section home-catalog-showcase home-catalog-showcase--newbuilds" data-home-section="newbuilds">
    <div class="container">
      ${sectionHeading({ kicker: "Квартиры в новых домах", title: "Новостройки", intro: "Начните с Шахт: сравните адреса и планировки, обсудите покупку с нашим офисом." })}
      <p class="home-newbuilds-benefit">Подбор новостройки бесплатно — за вас платит застройщик</p>
      <div class="editorial-grid">
        ${local ? `<article class="editorial-card home-newbuilds-feature">
          <div class="home-newbuilds-feature__copy"><p class="eyebrow">${esc(local.address)}</p><h3>${esc(local.name)}</h3><p>Подберём квартиру в комплексе под ваши планы и бюджет.</p><a class="button button--primary" href="${ctx.href("zhk-aleksandrovskiy-park.html")}">Квартиры в Александровском парке <span aria-hidden="true">↗</span></a></div>
          ${media?.image ? `<figure class="home-newbuilds-feature__media">${catalogPicture(ctx, media.image, { sizes: "(max-width: 760px) calc(100vw - 32px), 660px" })}<figcaption>${esc(media.description)} · ${esc(media.caption)}</figcaption></figure>` : ""}
        </article>` : ""}
        <article class="editorial-card"><p class="eyebrow">Местный рынок</p><h3>Новостройки Шахт</h3><p>Сравните комплексы и выберите расположение для будущего дома.</p><a class="text-link" href="${ctx.href("novostroyki-shakhty.html")}">Смотреть новостройки Шахт ↗</a></article>
        <article class="editorial-card"><p class="eyebrow">Рядом с Шахтами</p><h3>Новостройки Ростова и области</h3><p>Рассмотрите квартиры в Ростове-на-Дону и соседних городах.</p><a class="text-link" href="${ctx.href("newbuilds.html")}">Смотреть комплексы региона ↗</a></article>
      </div>
    </div>
  </section>`;
}

function constructionFeatureScore(item) {
  const priceScore = item.priceStatus === "dated-confirmed" ? 14 : item.priceStatus === "request" ? 10 : item.priceStatus === "individual" ? 8 : 5;
  return priceScore + (catalogMediaWidth(item.mainImage) >= 960 ? 6 : 0) + [item.area, item.floors, item.bedrooms, item.bathrooms, item.material, item.pricePackage].filter((value) => value !== null && value !== undefined && value !== "").length;
}

function constructionAreaBucket(item) {
  return item.area < 90 ? "compact" : item.area < 130 ? "medium" : "large";
}

function selectFeaturedConstruction(items, limit = 6) {
  const ranked = items.filter((item) => item.mainImage?.src).slice().sort((left, right) => constructionFeatureScore(right) - constructionFeatureScore(left) || left.area - right.area);
  const selected = [];
  const builders = new Set();
  for (const item of ranked) {
    if (!builders.has(item.builderId)) {
      selected.push(item);
      builders.add(item.builderId);
    }
  }
  const profiles = new Set(selected.map((item) => `${item.builderId}:${constructionAreaBucket(item)}:${item.floors}`));
  for (const item of ranked) {
    const profile = `${item.builderId}:${constructionAreaBucket(item)}:${item.floors}`;
    if (!selected.includes(item) && !profiles.has(profile)) {
      selected.push(item);
      profiles.add(profile);
    }
    if (selected.length === limit) return selected;
  }
  for (const item of ranked) {
    if (!selected.includes(item)) selected.push(item);
    if (selected.length === limit) break;
  }
  return selected;
}

function homeConstructionCard(ctx, item) {
  const confirmed = item.priceStatus === "dated-confirmed" && Number.isFinite(item.price);
  const price = confirmed ? `от ${formatPrice(item.price)}` : "Стоимость по расчёту";
  const note = confirmed ? `${item.pricePackage || "Комплектация"} · ${item.priceDate || "дата уточняется"}` : "Смета зависит от участка и комплектации";
  const projectType = item.projectType === "individual" ? "Индивидуальный проект" : "Типовой проект";
  const mainImage = { ...item.mainImage, alt: `${item.title}: ${item.imageKind || "изображение дома"}` };
  return `<article class="home-catalog-card" data-home-construction="${esc(item.slug)}" data-price-status="${esc(item.priceStatus)}"><a class="home-catalog-card__media" href="${ctx.href(constructionProjectPath(item))}">${catalogPicture(ctx, mainImage, { sizes: "(max-width: 620px) calc(100vw - 32px), (max-width: 1024px) 46vw, 30vw", fit: item.imageKind === "Планировка проекта" ? "contain" : "cover" })}</a><div class="home-catalog-card__body"><p class="home-catalog-card__location">${esc(projectType)}</p><h3><a href="${ctx.href(constructionProjectPath(item))}">${esc(item.title)}</a></h3><dl class="home-catalog-card__project-facts"><div><dt>Площадь</dt><dd>${esc(String(item.area).replace(".", ","))} м²</dd></div><div><dt>Этажность</dt><dd>${esc(item.floors || "Уточняется")}</dd></div><div><dt>${item.bedrooms ? "Спальни" : "Материал"}</dt><dd>${esc(item.bedrooms || item.material || "Уточняется")}</dd></div></dl><strong class="home-catalog-card__price">${esc(price)}</strong><small>${esc(note)}</small><a class="home-catalog-card__cta" href="${ctx.href(constructionProjectPath(item))}">Смотреть проект <span aria-hidden="true">↗</span></a></div></article>`;
}

function homeFeaturedConstruction(ctx) {
  const items = selectFeaturedConstruction(ctx.constructionProjects?.items || []);
  if (!items.length) return "";
  return `<section class="section section--stone home-catalog-showcase home-catalog-showcase--construction" data-home-section="construction"><div class="container"><div class="home-catalog-showcase__heading"><div><p class="eyebrow">Дома под ключ</p><h2>Проекты для разных участков и сценариев</h2></div><p>Сравните проекты по площади, этажности и комплектации. Обсудим смету строительства для вашего участка и семейного бюджета.</p></div><div class="home-catalog-grid" data-reveal-group>${items.map((item) => homeConstructionCard(ctx, item)).join("")}</div><a class="button button--ghost home-catalog-showcase__all" href="${ctx.href("construction.html")}">Все 26 проектов</a></div></section>`;
}

function constructionFaq() {
  const items = [
    ["Это готовые дома в продаже?", "Нет. Это проекты для обсуждения строительства. Участок, возможность реализации, подрядчик, срок и смета подтверждаются отдельно."],
    ["Можно использовать указанную стоимость как окончательную?", "Нет. Для части проектов показаны датированные или архивные ориентиры. Текущая смета появляется только после проверки участка и выбранной комплектации."],
    ["Офис Домиан строит дома?", "Нет. Офис помогает сопоставить проект, участок и условия предложения, а договор строительства заключается с выбранным исполнителем после проверки документов."],
    ["Можно изменить планировку?", "Возможность адаптации зависит от проекта, конструктивной схемы и исполнителя. Изменения нужно зафиксировать в проектной документации и смете."],
    ["Что нужно для первого расчёта?", "Площадь и состав семьи, сведения об участке, желаемая комплектация, инженерия и доступный бюджет." ]
  ];
  return `<section class="section construction-faq"><div class="container faq-layout"><div><p class="eyebrow">Вопросы до расчёта</p><h2>Проект — только начало</h2><p>Выберите проект и расскажите об участке. Поможем подготовить вопросы по планировке, комплектации и расчёту строительства.</p></div><div class="faq-list">${items.map(([question, answer], index) => `<details${index === 0 ? " open" : ""}><summary>${esc(question)}<span aria-hidden="true">+</span></summary><p>${esc(answer)}</p></details>`).join("")}</div></div></section>`;
}

export function renderConstruction(ctx) {
  const items = ctx.constructionProjects?.items || [];
  const page = { path: "construction.html", pageType: "construction-catalog", title: "Строительство домов под ключ — каталог проектов | Домиан Шахты", description: "Проекты домов для строительства: площади, этажность, планировки, материалы, комплектации и честные статусы стоимости. Запрос актуального расчёта через Домиан Шахты.", eyebrow: "Проекты домов", h1: "Строительство дома начинается с сравнимых параметров", lead: "Выберите типовой или индивидуальный проект для вашего участка. Поможем обсудить планировку, подрядчика, комплектацию и расчёт строительства под ваши задачи.", primaryCta: { label: "Выбрать проект", href: "#construction-projects" }, secondaryCta: { label: "Запросить расчёт", href: "#lead-form-section" }, heroFacts: [`${items.length} проектов`, "1–2 этажа", "площади и комплектации"], heroImage: "modern-house", heroImageAlt: "Современный частный дом" };
  const advantages = `<section class="section"><div class="container">${sectionHeading({ kicker: "До выбора подрядчика", title: "Сравнивайте не только фасад", intro: "Одинаковая площадь может означать разный состав работ, конструктив, инженерию и готовность дома." })}<ol class="criteria-list"><li><span>01</span><strong>Посадка проекта на конкретный участок</strong></li><li><span>02</span><strong>Письменный состав комплектации</strong></li><li><span>03</span><strong>Актуальная смета и внешние коммуникации</strong></li><li><span>04</span><strong>Проектная документация, договор и порядок приёмки</strong></li></ol></div></section>`;
  const catalog = `<section class="section section--stone product-catalog-section" id="construction-projects" data-product-catalog="construction"><div class="container"><div class="product-catalog__heading"><div><p class="eyebrow">Каталог проектов</p><h2>От компактных одноэтажных до индивидуальных домов</h2></div><p>Фильтры помогают сравнить проекты по площади и этажности. Стоимость всегда требует актуального расчёта.</p></div><form class="product-filters product-filters--construction" data-product-filters role="search"><label><span>Проект дома</span><input type="search" name="query" placeholder="Например, 85 м² или три спальни"></label><label><span>Площадь</span><select name="area"><option value="">Любая</option><option value="0-89.99">До 90 м²</option><option value="90-129.99">90–130 м²</option><option value="130-9999">От 130 м²</option></select></label><label><span>Этажность</span><select name="floors"><option value="">Любая</option><option value="1">1 этаж</option><option value="2">2 этажа</option></select></label><button class="button button--ghost" type="reset">Сбросить</button></form><p class="product-catalog__count" aria-live="polite">Показано <strong data-product-count>${items.length}</strong> из ${items.length}</p><div class="product-grid" data-product-grid>${items.map((item) => constructionCard(ctx, item)).join("")}</div><div class="product-empty" data-product-empty hidden><h3>Проектов по фильтрам не найдено</h3><p>Измените диапазон или передайте задачу для индивидуального разбора.</p></div></div></section>`;
  const process = processSection({ kicker: "Маршрут", title: "От идеи к проверяемой смете", items: [{ title: "Задача и участок", text: "Фиксируются площадь, состав семьи, география, доступ и исходные данные земли." }, { title: "Проект и конструктив", text: "Сопоставляются планировка, материалы, фундамент, кровля и возможность адаптации." }, { title: "Комплектация", text: "Работы, инженерия, отделка и исключения закрепляются письменно." }, { title: "Расчёт и договор", text: "Исполнитель актуализирует стоимость, срок, гарантии и порядок приёмки." }] });
  const body = `${hero(ctx, page)}${advantages}${catalog}${builtExamplesSection(ctx, catalogPicture)}${process}${constructionFaq()}${leadForm(ctx, { type: "house-builder", goal: "buy", propertyType: "house", market: "primary", title: "Запросить актуальный расчёт проекта", text: "Укажите желаемую площадь, этажность и наличие участка. Офис поможет определить, какие данные нужно запросить у исполнителя." })}`;
  return layout(ctx, page, body, { active: "construction", breadcrumbs: [{ label: "Главная", href: "" }, { label: "Дома", href: "houses.html" }, { label: "Строительство под ключ", href: page.path }] });
}

export function renderConstructionBuilder(ctx) {
  const page = {
    path: "construction/builders/postroim-dom.html",
    pageType: "construction-builder",
    title: "Построим Дом — строительство и построенные дома | Домиан Шахты",
    description: "Компания «Построим Дом»: строительство домов в Ростовской области и на участках в Шахтах. Шесть построенных домов, направления работы и заявка в офис Домиан на Маяковского.",
    h1: "Построим Дом: строительство домов в Ростовской области"
  };
  const body = constructionBuilderBody(ctx, catalogPicture) + leadForm(ctx, {
    type: "house-builder",
    sourceCta: "builder_postroim_dom",
    goal: "consultation",
    propertyType: "house",
    originPage: page.path,
    title: "Обсудить участок, площадь и бюджет",
    text: "Заявка поступает в офис Домиан на Маяковского, а не напрямую строителям. Офис поможет подготовить исходные данные для обсуждения с компанией «Построим Дом»."
  });
  return layout(ctx, page, body, { active: "construction", breadcrumbs: [{ label: "Главная", href: "" }, { label: "Строительство домов", href: "construction.html" }, { label: "Построим Дом", href: page.path }] });
}

export function renderConstructionProject(ctx, item) {
  if (item.recordType === "built-object") {
    const page = { path: constructionProjectPath(item), pageType: "construction-project", title: `${item.title} — Построим Дом | Домиан Шахты`, description: `${item.title}: пример построенного объекта компании «Построим Дом». Фотография и характеристики; обсудите строительство на своём участке в Шахтах.`, h1: item.title };
    const body = builtExampleBody(ctx, item, catalogPicture) + leadForm(ctx, { type: "house-builder", goal: "consultation", originPage: page.path, title: "Обсудить строительство на вашем участке", text: "Назовите адрес участка, желаемую площадь и бюджет. Заявка поступает в офис Домиан на Маяковского, а не напрямую строителям." });
    return layout(ctx, page, body, { active: "construction", breadcrumbs: [{ label: "Главная", href: "" }, { label: "Строительство", href: "construction.html" }, { label: item.title, href: page.path }] });
  }
  const price = constructionPrice(item);
  const payment = constructionMonthlyPayment(item);
  const projectType = item.projectType === "individual" ? "Индивидуальный" : "Типовой";
  const page = { path: constructionProjectPath(item), pageType: "construction-project", title: `${item.title} — проект дома ${String(item.area).replace(".", ",")} м² | Домиан Шахты`, description: `${item.title}: площадь ${String(item.area).replace(".", ",")} м², ${item.floors || "этажность уточняется"}. Комплектация и актуальный расчёт для конкретного участка.`, h1: item.title };
  const facts = [["Тип", projectType], ["Площадь", `${String(item.area).replace(".", ",")} м²`], ["Этажность", item.floors], ["Спальни", item.bedrooms], ["Санузлы", item.bathrooms], ["Материалы", item.material], ["Комплектация", item.pricePackage], ["Расчёт платежа", payment]].filter(([, value]) => value !== null && value !== undefined && value !== "");
  const galleryMedia = [...new Map((item.gallery || []).filter((media) => media.src !== item.mainImage?.src).map((media) => [media.src, media])).values()];
  const hasBuiltExamples = item.imageKind === "Пример построенного дома";
  const heroDescription = `${projectType} проект площадью ${String(item.area).replace(".", ",")} м²${item.floors ? `, этажей: ${item.floors}` : ""}${item.bedrooms ? `, спален: ${item.bedrooms}` : ""}${item.bathrooms ? `, санузлов: ${item.bathrooms}` : ""}. Посадка на участок, комплектация, инженерия, срок и итоговая смета подтверждаются перед строительством.`;
  const heroImage = { ...item.mainImage, alt: `${item.title}: ${item.imageKind || "изображение дома"}` };
  const heroBlock = `<header class="catalog-detail__hero catalog-detail__hero--construction" data-construction-project="${esc(item.slug)}"><div class="container catalog-detail__hero-layout"><div><p class="eyebrow">${esc(projectType)} проект</p><h1>${esc(item.title)}</h1><p>${esc(heroDescription)}</p><div class="catalog-detail__price"><span>Стоимость</span><strong>${esc(price.value)}</strong>${payment ? `<span>${esc(payment)}</span>` : ""}<small>${esc(price.note)}</small></div><div class="hero-actions"><a class="button button--primary" href="#lead-form-section" data-lead-category="house" data-lead-label="${esc(item.title)}">Запросить расчёт</a><a class="button button--ghost" href="${ctx.href("construction.html")}">К проектам</a></div></div><div class="catalog-detail__media">${catalogPicture(ctx, heroImage, { priority: true, sizes: "(max-width: 820px) calc(100vw - 32px), 52vw", fit: item.builderId === "partner-selection" ? "contain" : "cover" })}<span>${esc(item.imageKind || "Проектное изображение")}</span></div></div></header>`;
  const factsBlock = `<section class="section"><div class="container catalog-detail__facts"><div><p class="eyebrow">Параметры</p><h2>Основа для сравнения</h2><p>Площадь и планировка помогают сравнить варианты. Возможность реализации подтверждается после проверки участка.</p></div><dl>${facts.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl></div></section>`;
  const scope = `<section class="section section--stone"><div class="container product-scope-grid"><div><p class="eyebrow">Комплектация</p><h2>Что входит в расчёт</h2><ul>${item.included.map((value) => `<li>${esc(value)}</li>`).join("")}</ul></div><div><p class="eyebrow">До расчёта</p><h2>Что нужно уточнить</h2><ul>${item.clarify.map((value) => `<li>${esc(value)}</li>`).join("")}</ul></div></div></section>`;
  const galleryHeading = hasBuiltExamples
    ? { kicker: "Построенные дома", title: "Примеры близкого архитектурного профиля", intro: "Фотографии сопоставлены с проектом по планировочному профилю и архитектурным признакам. Точное соответствие выбранной планировке, фасаду и комплектации подтверждается агентством перед расчётом. Каждое фото можно открыть в полном размере." }
    : { kicker: "Архитектура", title: "Виды проекта", intro: "Визуализации показывают проектное решение, а не построенный объект на конкретном участке." };
  const gallery = galleryMedia.length ? `<section class="section catalog-gallery"><div class="container">${sectionHeading(galleryHeading)}<div class="catalog-gallery__grid">${galleryMedia.map((media, index) => {
    const publicMedia = { ...media, alt: `${item.title}: ${hasBuiltExamples ? "пример построенного дома" : "архитектурный вид"} ${index + 1}` };
    const image = catalogPicture(ctx, publicMedia, { sizes: "(max-width: 820px) calc(100vw - 32px), 48vw", fit: item.builderId === "partner-selection" ? "contain" : "cover" });
    return `<figure>${hasBuiltExamples ? `<a class="catalog-gallery__photo-link" href="${ctx.href(media.src)}" target="_blank" rel="noopener" aria-label="Открыть фотографию в полном размере">${image}</a>` : image}</figure>`;
  }).join("")}</div></div></section>` : "";
  const plans = item.floorPlans?.length ? `<section class="section section--stone"><div class="container">${sectionHeading({ kicker: "Планировка", title: "Схема помещений", intro: "Размеры и изменения необходимо сверить с рабочей документацией перед договором." })}<div class="catalog-plan-grid">${item.floorPlans.map((media, index) => `<figure>${catalogPicture(ctx, { ...media, alt: `${item.title}: планировка ${index + 1}` }, { sizes: "(max-width: 820px) calc(100vw - 32px), 48vw", fit: "contain" })}</figure>`).join("")}</div></div></section>` : "";
  const body = `${heroBlock}${factsBlock}${scope}${gallery}${plans}${leadForm(ctx, { type: "house-builder", goal: "buy", propertyType: "house", market: "primary", originPage: page.path, title: `Запросить расчёт: ${item.title}`, text: "Оставьте контакт и укажите, есть ли участок. Проект, комплектация и стоимость будут уточняться отдельно." })}`;
  return layout(ctx, page, body, { active: "construction", breadcrumbs: [{ label: "Главная", href: "" }, { label: "Строительство", href: "construction.html" }, { label: item.title, href: page.path }] });
}

export function renderLocationsIndex(ctx) {
  const page = { path: "locations/index.html", pageType: "location", title: "География работы — Шахты и соседние территории", description: "Шахты, Каменоломни, Новошахтинск, микрорайон Аютинский города Шахты и Красный Сулин: покупка, продажа и оценка недвижимости.", eyebrow: "Пять территорий", h1: "Недвижимость в Шахтах и рядом", lead: "Сравниваем конкретные адреса, типы недвижимости и ежедневные маршруты в пяти территориях.", primaryCta: { label: "Выбрать территорию", href: "#locations" }, secondaryCta: { label: "Виды недвижимости", href: "apartments.html" }, heroFacts: ["Шахты", "Каменоломни", "Новошахтинск · Аюта · Красный Сулин"], heroImage: "modern-apartment-house" };
  const cards = `<section class="section location-section" id="locations"><div class="container">${locationCards(ctx, true)}</div></section>`;
  const method = criteriaSection({ kicker: "Как сравнивать", title: "Одинаковая таблица — разные выводы", intro: "Сравнивайте конкретные адреса и типы объектов, а не названия территорий.", items: ["цель покупки или продажи", "тип и характеристики объекта", "ежедневные маршруты", "состояние и доступ", "документы", "полный бюджет"] });
  const body = `${hero(ctx, page)}${cards}${method}${leadForm(ctx, { type: "service", goal: "buy", title: "Сравнить территории под ваш запрос", text: "Назовите тип недвижимости, ключевые маршруты и критерии — офис поможет определить следующий шаг." })}`;
  return layout(ctx, page, body, { active: "locations", breadcrumbs: [{ label: "Главная", href: "" }, { label: "География", href: page.path }] });
}

function locationSearchSection(ctx, location) {
  const available = visibleListings(ctx);
  const initial = searchLocationInventory(available, location);
  const localCandidates = initial.local;
  const nearbyCandidates = initial.nearby;
  const typeOptions = Object.entries(SEARCH_CATEGORIES).map(([value, label]) => `<option value="${value}">${esc(label)}</option>`).join("");
  const territoryOptions = ctx.locations.map((item) => `<option value="${esc(item.slug)}" data-url="${ctx.href(`locations/${item.slug}.html`)}"${item.slug === location.slug ? " selected" : ""}>${esc(item.name)}</option>`).join("");
  const typeButtons = Object.entries(SEARCH_CATEGORIES).map(([value, label]) => `<button type="button" data-location-type="${value}" aria-pressed="${value === "all" ? "true" : "false"}">${esc(label)}</button>`).join("");
  const localCards = localCandidates.map((item) => listingCard(ctx, item, { searchScope: "local" })).join("");
  const nearbyCards = nearbyCandidates.map((item, index) => listingCard(ctx, item, { searchScope: "nearby" }).replace(" data-reveal>", `${index >= 6 ? " hidden" : ""} data-reveal>`)).join("");
  const noResults = initial.local.length === 0;
  const showNearby = initial.showNearbyAutomatically;
  const nearbyBlock = nearbyCandidates.length ? `<div class="location-nearby" data-nearby-section${showNearby ? "" : " hidden"}><div class="container"><div class="location-results__heading"><div><p class="eyebrow">Расширение географии</p><h2>${location.slug === "ayutinskiy" ? "В других локациях Шахт и поблизости" : "В других локациях поблизости"}</h2></div><p>Те же тип и диапазон цены; фактическая территория указана в каждой карточке.</p></div><div class="listing-grid location-listing-grid" data-nearby-grid>${nearbyCards}</div></div></div>` : "";
  return `<section class="location-search" id="location-search" data-location-search data-location="${esc(location.slug)}" data-location-name="${esc(location.name)}" data-nearby-threshold="${NEARBY_AUTO_THRESHOLD}">
    <div class="container location-search__shell">
      <div class="location-search__heading"><div><p class="eyebrow">Поиск по каталогу офиса</p><h2>Найти недвижимость в ${esc(location.namePrepositional)}</h2></div><p>${location.slug === "shakhty" ? `<a class="text-link" href="${ctx.href("houses.html#offers")}">Дома в Шахтах ↗</a> · <a class="text-link" href="${ctx.href("apartments.html#offers")}">Квартиры в Шахтах ↗</a> · <a class="text-link" href="${ctx.href(initial.local.some(item => categoryForListing(item) === "lands") ? "lands.html#offers" : "lands.html")}">Участки в Шахтах ↗</a>` : "Выберите тип недвижимости и бюджет. Поможем сравнить предложения и договориться о просмотре."}</p></div>
      <form class="location-search__form" data-location-search-form action="${ctx.href(`locations/${location.slug}.html`)}" method="get">
        <label><span>Территория</span><select name="location">${territoryOptions}</select></label>
        <label><span>Тип недвижимости</span><select name="type">${typeOptions}</select></label>
        <label><span>Цена от, ₽</span><input name="priceMin" type="text" inputmode="numeric" autocomplete="off" placeholder="Не ограничено"></label>
        <label><span>Цена до, ₽</span><input name="priceMax" type="text" inputmode="numeric" autocomplete="off" placeholder="Не ограничено"></label>
        <button class="button button--primary" type="submit">Показать</button>
        <button class="button button--ghost" type="reset">Сбросить</button>
        <p class="location-search__status" data-location-search-status role="status" hidden></p>
      </form>
      <div class="location-search__types" aria-label="Быстрый выбор типа">${typeButtons}</div>
    </div>
    <div class="container location-results" aria-live="polite">
      <div class="location-results__heading"><div><p class="eyebrow">В выбранной территории</p><h2>Предложения в ${esc(location.namePrepositional)}</h2></div><p><strong data-local-count>${initial.local.length}</strong> ${initial.local.length === 1 ? "объект в каталоге" : "объектов в каталоге"}</p></div>
      <p class="location-results__empty" data-local-empty${noResults ? "" : " hidden"}>По выбранным критериям в ${esc(location.namePrepositional)} доступных объектов каталога сейчас нет. <strong>Что обязательно должно быть в новом жилье?</strong> Укажите бюджет, район и одно условие, без которого вариант не подойдёт. Например, спальня на первом этаже или дорога до работы без машины. <a href="#lead-form-section">Передать критерии</a></p>
      <div class="listing-grid location-listing-grid" data-local-grid>${localCards}</div>
      <a class="inventory-request text-link" data-place="${esc(location.namePrepositional)}" href="#lead-form-section"${noResults ? " hidden" : ""}>Подобрать жильё в ${esc(location.namePrepositional)}</a>
      <button class="button button--ghost location-results__nearby-toggle" type="button" data-nearby-toggle${initial.local.length >= NEARBY_AUTO_THRESHOLD && initial.nearby.length ? "" : " hidden"}>Показать варианты в других локациях</button>
      <p class="location-results__all-empty" data-all-empty${noResults && initial.nearby.length === 0 ? "" : " hidden"}>Подходящих подтверждённых объектов нет и в указанных соседних локациях. Измените тип или цену либо оставьте запрос на подбор.</p>
    </div>
    ${nearbyBlock}
  </section>`;
}

function locationArticle(content) {
  return `<article class="section location-article"><div class="container location-article__layout"><header><p class="eyebrow">Практический разбор территории</p><h2>${esc(content.articleTitle)}</h2><p>${esc(content.articleIntro)}</p></header><div class="location-article__content">${content.sections.map((section) => `<section><h3>${esc(section.title)}</h3>${section.paragraphs.map((paragraph) => `<p>${esc(paragraph)}</p>`).join("")}${section.checklist?.length ? `<ul>${section.checklist.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>` : ""}</section>`).join("")}</div></div></article>`;
}

function locationRelatedGuides(ctx, content) {
  const guides = content.relatedGuides.map((slug) => ctx.guides.find((guide) => guide.slug === slug)).filter(Boolean);
  return `<section class="section section--stone location-guides"><div class="container">${sectionHeading({ kicker: "Полезные статьи", title: "Продолжить проверку", intro: "Материалы для подготовки к просмотру, сравнению и покупке конкретного объекта." })}<div class="location-guides__grid">${guides.map((guide) => `<article${guide.slug === choiceGuide ? ' id="choice-guide"' : ""}><p>${esc(guide.readTime)}</p><h3><a href="${ctx.href(`guides/${guide.slug}.html`)}">${esc(guide.title)}</a></h3><p>${esc(guide.description)}</p><a class="text-link" href="${ctx.href(`guides/${guide.slug}.html`)}">Читать статью ↗</a></article>`).join("")}</div></div></section>`;
}

function locationFaq(content, location) {
  return `<section class="section location-faq"><div class="container location-faq__layout"><div><p class="eyebrow">Вопросы и ответы</p><h2>О недвижимости в ${esc(location.namePrepositional)}</h2><p>Поможем применить эти ответы к выбранной недвижимости и подготовить следующий шаг.</p></div><div class="location-faq__list">${content.faq.map(([question, answer]) => `<details><summary>${esc(question)}</summary><p>${esc(answer)}</p></details>`).join("")}</div></div></section>`;
}

export function renderLocation(ctx, location) {
  const content = ctx.locationContent[location.slug];
  const seoName = location.slug === "ayutinskiy" ? "Микрорайон Аютинский (Аюта)" : location.name;
  const page = { path: `locations/${location.slug}.html`, pageType: "location", title: `Недвижимость в ${location.namePrepositional} — поиск объектов | Домиан`, description: `${seoName}: подтверждённые объекты, фильтры по типу и цене, предложения в соседних локациях и практический разбор выбора недвижимости.`, eyebrow: location.kicker, h1: `Недвижимость в ${location.namePrepositional}`, lead: location.intro, primaryCta: { label: "Найти объект", href: "#location-search" }, secondaryCta: { label: "Оставить запрос", href: "#lead-form-section" }, heroFacts: [location.administrativeName, ...location.types.slice(0, 2)], heroImage: locationMedia[location.slug].hero, heroImageAlt: locationMedia[location.slug].heroAlt };
  if (location.slug === "shakhty") {
    page.title = "Недвижимость в Шахтах — квартиры и дома с ценами | Домиан";
    page.lead = page.description = "Сравните квартиры и дома в Шахтах по району и бюджету. Посмотрите, что предлагают до 3 млн ₽, и рассчитайте доплату при продаже своего жилья.";
  }
  if (location.slug === "kamenolomni") { page.title = "Купить дом в Каменоломнях — дома и участки | Домиан"; page.h1 = "Купить дом в Каменоломнях"; page.lead = "Сравните предложения домов и участков в Каменоломнях. Уточним адрес, состояние, коммуникации и документы; при необходимости подключим кадастрового инженера."; }
  const cadastre = location.slug === "kamenolomni" ? editorialSection(ctx, { title: "Кадастровые работы в Каменоломнях", items: [{ title: "Границы земли и документы на дом", paragraphs: ["Перед покупкой или продажей обсудите с Ольгой Черненко сведения ЕГРН, границы участка и характеристики построек. Стоимость зависит от задачи и исходных документов."], links: [{ label: "Межевание и кадастровые работы", href: "kadastrovye-raboty.html" }] }] }) : "";
  const taskLinks = location.slug === "shakhty" ? `<nav class="container hero-actions" aria-label="Задачи по недвижимости в Шахтах">
    <a class="button button--ghost" href="${ctx.href("novostroyki-shakhty.html")}">Сравнить новостройки Шахт и Каменоломен</a>
    <a class="button button--ghost" href="${ctx.href("guides/podrabotannye-territorii-shahty.html")}">Проверить дом на подработанной территории</a>
    <a class="button button--ghost" href="${ctx.href("valuation.html")}">Оценить недвижимость перед продажей</a>
  </nav>` : "";
  const body = `${hero(ctx, page)}${taskLinks}${locationSearchSection(ctx, location)}${location.slug === "shakhty" ? budgetSummary(ctx, esc) : ""}${cadastre}${locationArticle(content)}${(content.extraSections || []).map(section => renderSection(ctx, section)).join("")}${locationRelatedGuides(ctx, content)}${locationFaq(content, location)}${leadForm(ctx, { type: "service", goal: "buy", territory: location.name, title: `Подбор недвижимости в ${location.namePrepositional}`, text: "Выбранная территория, тип и цена уже сохраняются. Добавьте контакт и важные детали запроса." })}`;
  return layout(ctx, page, body, { active: location.slug, breadcrumbs: [{ label: "Главная", href: "" }, { label: "Города и районы", href: "locations/index.html" }, { label: location.name, href: page.path }] });
}

function guideGroups(ctx, guides) {
  const groups = [
    ["Выбрать квартиру или дом", [choiceGuide, roomGuide, "kvartira-s-agv-shakhty"]],
    ["Сравнить районы и города", ["shakhty-novoshakhtinsk-ili-krasnyy-sulin", "novocherkassk-ili-rostov-iz-shakht",
      "iz-persianovki-kuda-pereehat", "krasnyy-sulin-dom-i-doroga-v-shakhty", "dom-v-ayute-shakhty-podezd-i-dvor"]],
    ["Продать и переехать", [saleGuide, "kak-podgotovit-nedvizhimost-k-prodazhe-v-shakhtah"]],
    ["Проверить дом и участок", []]
  ];
  const buckets = groups.map(() => []);
  for (const guide of guides) {
    const index = groups.findIndex(([, slugs]) => slugs.includes(guide.slug));
    buckets.at(index).push(guide);
  }
  return groups.map(([title], i) => !buckets[i].length ? "" : `<div class="container guide-group"><h2>${title}</h2>
    <div class="guide-grid">${buckets[i].map(g => `<article class="guide-card"><span>${esc(g.readTime)}</span>
      <h3><a href="${ctx.href('guides/' + g.slug + '.html')}">${esc(g.title)}</a></h3><p>${esc(g.description)}</p></article>`).join("")}</div></div>`).join("");
}

function guideReferences(ctx, guide) {
  const sources = (guide.publicationStyle === "agency" ? [] : guide.sources || []).filter(s => {
    try { return new URL(s.url).protocol === "https:"; } catch { return false; }
  });
  const more = guide.slug === "shakhty-novoshakhtinsk-ili-krasnyy-sulin"
    ? `<a class="text-link" href="${ctx.href("guides/iz-persianovki-kuda-pereehat.html")}">Куда переехать из Персиановки?</a>` : "";
  return more + (sources.length ? `<section class="guide-section" data-guide-sources><h2>Источники</h2><ul>
      ${sources.map(s => `<li><a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.label)}</a>${s.checkedAt ? ' · дата обращения ' + esc(s.checkedAt.split('-').reverse().join('.')) : ''}</li>`).join("")}</ul></section>` : "");
}

export function renderGuidesIndex(ctx, guides) {
  const page = { path: "guides/index.html", pageType: "guides", title: "Материалы о недвижимости и сделках в Шахтах — Домиан", description: "Информационные материалы о квартирах, домах, участках, территориях и подготовке разных типов недвижимости к продаже в Шахтах.", eyebrow: "Полезные материалы", h1: "Короткие ответы и рабочие чек-листы", lead: "Поможем выбрать квартиру, дом или участок и подготовить покупку. В статьях разберём просмотр, документы и будущие расходы; на встрече применим этот план к вашей недвижимости.", primaryCta: { label: "Выбрать материал", href: "#guide-list" }, secondaryCta: { label: "Виды недвижимости", href: "apartments.html" }, heroFacts: ["подбор жилья", "подготовка покупки", "помощь с документами"], heroImage: "client-meeting" };
  const list = `<section class="section" id="guide-list"><div class="container guide-index-intro"><div class="guide-intro-media">${editorialImage(ctx, "architecture-detail", "Фрагмент фасада современной архитектуры", { sizes: "(max-width: 820px) 42vw, 280px" })}</div><p>Материалы помогают проверить качество строительства и подготовиться к разговору об объекте.</p></div>${guideGroups(ctx, guides)}</section>`;
  const body = `${hero(ctx, page)}${list}${leadForm(ctx, { type: "service", title: "Нужен разбор после чтения?", text: "Опишите тип недвижимости и ситуацию — офис определит, какие данные нужны дальше." })}`;
  return layout(ctx, page, body, { active: "guides", breadcrumbs: [{ label: "Главная", href: "" }, { label: "Гайды", href: page.path }] });
}

function offerBlock(ctx, offer, kamen) {
  function card({ x, complex, label, detail }) {
    const photo = complex ? catalogPicture(ctx, x.cover, { sizes: "(max-width: 700px) 30vw, 240px" })
      : listingPicture(ctx, x.image, { sizes: "(max-width: 700px) 30vw, 240px" });
    const facts = complex ? [] : [x.area > 0 && `${x.area} м²`, x.landArea > 0 && `${x.landArea} сот.`, x.rooms > 0 && `${x.rooms} комн.`].filter(Boolean);
    return `<a class="offer-card" data-analytics="property_card_open" href="${ctx.href(complex ? `newbuilds/${x.slug}.html` : listingPath(x))}">
      ${photo}<span><small>${esc(label)}</small><strong>${esc(x.title)}</strong>
      ${complex ? "" : `<b>${x.price > 0 ? formatPrice(x.price) : "Цена по запросу"}</b>${esc(facts.join(" · ").replace(/(\d)\.(\d)/g, "$1,$2"))}`}
      <small>${esc([complex ? x.district : x.address,detail].filter(Boolean).join(" · "))}</small></span></a>`;
  }
  const missing = offer.groups.filter(g => !g.cards.length);
  const title = kamen && offer.visible.length ? "Сейчас в продаже в Каменоломнях" : missing.length ? (offer.visible.length ? "Сейчас в продаже" : "Подбор по запросу") : offer.title;
  return `<section class="guide-offers"${offer.visible.length ? " data-guide-examples" : ""}>
    <h2>${esc(title)}</h2>
    ${offer.visible.length ? `<p>Цены в тексте приведены на дату разбора. Ниже — текущие предложения.</p>
    <div class="offer-grid">${offer.visible.map(card).join("")}</div>` : `<p>Сейчас в открытом каталоге нет подходящих предложений по теме «${esc(offer.title)}».</p>`}
    ${missing.length && offer.visible.length ? `<p>По запросу — ${esc(missing.map(g => g.label).join(", "))}.</p>` : ""}
    ${offer.groups.filter(g => g.cards.length).map(g => `<a class="text-link offer-more" href="${esc(ctx.href(g.href))}">${esc(g.caption)}</a>`).join("")}
    ${kamen ? "<h3>Какой дом в Каменоломнях подойдёт вашей семье?</h3>" : ""}
    <p>${esc(offer.hint)}</p><a class="button button--primary" href="#lead-form-section">${esc(offer.action)}</a>
    ${kamen ? `<a class="text-link" href="${ctx.href("locations/kamenolomni.html")}">Все предложения в Каменоломнях</a>` : ""}
  </section>`;
}

export function renderGuide(ctx, guide) {
  const page = { ...guide, path: `guides/${guide.slug}.html`, pageType: "guide", h1: guide.title, title: `${guide.title} — Домиан` };
  const offer = guideOffers(ctx, guide, visibleListings(ctx));
  const kamen = offer.groups[0].city === "Каменоломни" && offer.groups.length === 1;
  const toc = `<nav class="guide-toc" aria-label="Оглавление"><strong>В материале</strong><ol>${guide.sections.map((section, i) => `<li><a href="#${esc(section.id)}">${esc(section.title.replace(/^(\d+)[.)]\s+/u, (prefix, n) => Number(n) === i + 1 ? "" : prefix))}</a></li>`).join("")}</ol></nav>`;
  const content = guide.sections.map((section) => `<section class="guide-section" id="${esc(section.id)}"><h2>${esc(section.title)}</h2>${section.paragraphs.map((paragraph) => `<p>${esc(paragraph)}</p>`).join("")}${section.checklist ? `<div class="guide-checklist"><h3>Проверить</h3><ul>${section.checklist.map((item) => `<li>${esc(item)}</li>`).join("")}</ul></div>` : ""}</section>${section.id === offer.after ? offerBlock(ctx, offer, kamen) : ""}`).join("");
  const faq = guide.faq?.length ? `<section class="guide-section" id="guide-faq"><h2>Вопросы и ответы</h2>${guide.faq.map(([question, answer]) => `<details><summary>${esc(question)}</summary><p>${esc(answer)}</p></details>`).join("")}</section>` : "";
  const related = guide.relatedLinks?.length ? `<section class="guide-section"><h2>Следующий шаг по вашему объекту</h2><ul>${guide.relatedLinks.map(link => `<li><a href="${ctx.href(link.href)}">${esc(link.label)}</a></li>`).join("")}</ul></section>` : "";
  const valuation = offer.goal === "valuation";
  const primary = `<a class="text-link" href="#lead-form-section">${esc(kamen ? "Подобрать дом в Каменоломнях" : guide.leadLabel || ({ sell: "Обсудить продажу", consultation: "Задать вопрос", buy: "Запросить подбор" })[offer.goal] || offer.action)}</a>`;
  const note = !guide.author && guide.localContext ? `<aside class="local-note"><span>Локальный контекст</span><p>${esc(guide.localContext)}</p></aside>` : "";
  const cities = [...new Set(offer.groups.map(g => g.city))];
  const form = {
    type: valuation ? "valuation" : "service", goal: offer.goal, propertyType: offer.propertyType,
    market: offer.market || "", territory: cities.length === 1 ? cities[0] : "", territories: [...new Set([...ctx.locations.map(l => l.name), ...cities])],
    title: kamen ? "Индивидуальный подбор дома в Каменоломнях" : offer.action,
    placeholder: kamen ? "Например, до 6 млн ₽, спальня на первом этаже, место для двух машин" : "",
    text: nextStep, guideTopic: guide.title, sourceCta: offer.action
  };

  const body = `<article class="guide-article"><header class="guide-hero"><div class="container guide-hero__layout">
    <div><p class="eyebrow">Материал · ${esc(guide.readTime)}</p><h1>${esc(guide.title)}</h1>
    <p class="guide-answer">${esc(guide.answer)}</p>${primary}
    ${guide.author ? `<div class="guide-meta"><span>Автор: ${esc(guide.author)}</span></div>` : ""}</div>${toc}</div></header>
    <div class="container guide-layout"><div class="guide-content">${content}${note}${guideReferences(ctx, guide)}${related}${faq}</div>
    <aside class="guide-rail"><p>${valuation ? "Обсудите цену и условия продажи." : guide.publicationStyle === "agency" ? "Поможем подготовить покупку выбранной недвижимости." : "Примените чек-лист к реальному объекту."}</p>
    ${kamen || guide.relatedLinks?.some(l => l.href === guide.cta.href) ? "" : `<a class="text-link" href="${ctx.href(guide.cta.href)}" data-analytics="guide_to_catalog">${esc(guide.cta.label)}</a>`}
    <a class="text-link" href="${ctx.href("guides/index.html")}">Все материалы</a></aside></div></article>${leadForm(ctx, form)}`;
  return layout(ctx, page, body, { active: "guides", breadcrumbs: [{ label: "Главная", href: "" }, { label: "Гайды", href: "guides/index.html" }, { label: guide.title, href: page.path }] });
}

export function renderListing(ctx, listing) {
  const agent = listingAgent(ctx, listing);
  const administrator = listingContact(ctx);
  const contactCtx = { ...ctx, site: { ...ctx.site, phone: administrator.phone, phoneHref: administrator.phoneHref } };
  const agentContact = `<section class="section" data-listing-contact="administrator"${agent ? ` data-listing-agent="${esc(agent.id)}"` : ''}><div class="container profile-summary"><div><p class="eyebrow">Запись на просмотр</p><h2>${esc(administrator.name)}</h2><p>${esc(administrator.role)}</p>${agent ? `<p>Объект ведёт <a href="${ctx.href(`team/${agent.slug || agent.id}.html`)}">${esc(agent.shortName || agent.name)}</a></p>` : ''}</div><dl class="profile-facts"><div><dt>Телефон администратора</dt><dd>${phoneControl(ctx, listing, agent, "contact_block")}</dd></div></dl></div></section>`;
  const isApartment = ["apartment", "apartment-secondary", "apartment-newbuild"].includes(listing.type);
  const isLand = listing.type === "land";
  const isCommercial = listing.type === "commercial";
  const isNewbuild = listing.type === "apartment-newbuild";
  const section = isCommercial ? { label: "Коммерческая недвижимость", href: "commercial.html", active: "commercial" } : isLand ? { label: "Участки", href: "lands.html", active: "lands" } : isApartment ? { label: isNewbuild ? "Квартиры в новостройках" : "Квартиры", href: isNewbuild ? "new-build-apartments.html" : "apartments.html", active: "apartments" } : { label: "Дома", href: "houses.html", active: "houses" };
  const description = shortDescription(listing.description);
  const page = { path: listingPath(listing), pageType: "listing", listing, title: `${listing.title} — ${Number.isFinite(listing.price)?formatPrice(listing.price):'Цена по запросу'} | Домиан`, description, h1: listing.title };
  const promo = ctx.promoById?.get(listing.id);
  if (promo) Object.assign(page, { ogImage: promo.assets.post, ogWidth: 1080, ogHeight: 1350, ogAlt: listing.title });
  else if (listing.image?.src) Object.assign(page, { ogImage: listing.image.src, ogWidth: listing.image.width, ogHeight: listing.image.height, ogAlt: listing.title });
  const extra=listingFacts(listing);
  const roomLabel = listing.rooms === 0 ? "Студия" : Number.isInteger(listing.rooms) ? `${listing.rooms}-комнатная` : null;
  const facts = [
    [isLand ? "Площадь участка" : "Площадь", Number.isFinite(listing.area) ? `${String(listing.area).replace(".", ",")} м²` : isApartment ? "Уточняется" : null],
    ["Участок", Number.isFinite(listing.landArea) ? `${String(listing.landArea).replace(".", ",")} сот.` : null],
    ["Комнаты", roomLabel],
    ['Этаж',extra.floor],['Жилая площадь',extra.living?extra.living+' м²':null],['Кухня',extra.kitchen?extra.kitchen+' м²':null],
    ["Этажность", Number.isInteger(listing.floors) ? `${listing.floors} эт.` : null],
    ["Материал", listing.material],
    ["Статус", listing.status==='available'?ACTIVE_LABEL:({reserved:'Забронирован',sold:'Продан'}[listing.status]||listing.status)]
  ].filter(([, value]) => value);
  const factList = facts.map(([label, value]) => `<li><span>${esc(label)}</span><strong>${esc(value)}</strong></li>`).join("");
  const featureList = (listing.features || []).filter(feature => !feature.startsWith("Ориентир по платежу")).map((feature) => `<li>${esc(feature)}</li>`).join("");
  const gallery = (listing.gallery || []).map((image, index) => `<figure class="listing-gallery__item${index === 0 ? " listing-gallery__item--wide" : ""}">${listingPicture(ctx, image, { className: "listing-gallery__picture", sizes: index === 0 ? "(max-width: 760px) calc(100vw - 32px), 62vw" : "(max-width: 760px) calc(100vw - 32px), 38vw" })}</figure>`).join("");
  const gallerySection = gallery ? `<section class="section section--stone listing-gallery"><div class="container"><div class="section-heading"><div><p class="eyebrow">Фотографии объекта</p><h2>Галерея</h2></div></div><div class="listing-gallery__grid">${gallery}</div></div></section>` : "";
  const similar = similarListings(ctx.listings, listing);
  const place = catalogPlaces(ctx)[listing.location];
  const similarLink = `<a class="text-link inventory-request" data-similar-request href="#lead-form-section">Подобрать похожие варианты</a>`;
  const related = similar.length ? `<section class="section" data-similar-listings><div class="container"><div class="section-heading"><div><p class="eyebrow">Сравните варианты</p><h2>Похожие объекты</h2></div></div><div class="listing-grid pump-cards">${similar.map(item => listingCard(ctx, item)).join("")}</div>${similarLink}</div></section>` : `<div class="container">${similarLink}</div>`;
  const fullDescription = listing.description?.length > 300 ? `<section class="section listing-description"><div class="container"><h2>Подробнее об объекте</h2><div>${listing.description.split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z])/u).map(paragraph => `<p>${esc(paragraph)}</p>`).join("")}</div></div></section>` : "";
  const body = `<article class="listing-detail"><header class="listing-detail__hero"><div class="container listing-detail__hero-layout"><div class="listing-detail__copy"><p class="eyebrow">${esc(section.label)} · ${esc(listing.status === "available" ? ACTIVE_LABEL : "Статус объекта")}</p><h1>${esc(listing.title)}</h1><p class="listing-detail__address">${esc(listing.address || "Шахты")}</p><div class="listing-detail__price">${Number.isFinite(listing.price) ? formatPrice(listing.price) : "Цена по запросу"}</div>${entry(ctx, "", esc, listing)}${listingNumbers(listing)}${listingQuestions(listing)}<p>${esc(fullDescription ? description : listing.description || "")}</p><div class="hero-actions"><a class="button button--primary" href="#lead-form-section">Записаться на просмотр</a>${phoneControl(ctx, listing, agent, "hero")}${compareToggle(esc(listing.id))}</div></div><div class="listing-detail__media">${listingPicture(ctx, listing.image, { priority: true, sizes: "(max-width: 820px) calc(100vw - 32px), 52vw" })}</div></div></header><section class="section listing-detail__facts"><div class="container listing-detail__facts-layout"><div><p class="eyebrow">Характеристики</p><h2>Об объекте</h2><ul>${factList}</ul></div><ul>${featureList}</ul></div></section>${fullDescription}${agentContact}<div class="container listing-promo-link"><a class="button button--ghost" href="${ctx.href(promoPath(listing))}">Рекламный комплект <span aria-hidden="true">↗</span></a></div>${gallerySection}${Number.isFinite(listing.price) ? listingCalculator(listing) : ""}<div class="container">${districtLink(ctx, listing)}${listingShare(ctx, listing)}</div></article>${ctx.site.web3formsAccessKey ? viewingForm(contactCtx, listing, { phoneMarkup: phoneControl(ctx, listing, agent, "viewing_form") }) : leadForm(ctx, { type: listing.type, goal: "buy", propertyType: isCommercial ? "commercial" : isLand ? "land" : isApartment ? "apartment" : "house", market: isNewbuild ? "primary" : "secondary", originPage: page.path, title: `Записаться на просмотр: ${listing.title}`, text: "Оставьте телефон, чтобы согласовать просмотр объекта.", phone: administrator.phone, phoneHref: administrator.phoneHref, phoneMarkup: phoneControl(ctx, listing, agent, "viewing_form"), email: false, socials: false })}${related}`;
  return layout(ctx, page, body, { active: section.active, breadcrumbs: [{ label: "Главная", href: "" }, { label: section.label, href: section.href }, { label: listing.title, href: page.path }] });
}

export function renderPromo(ctx, model) {
  const { page, body } = promoPage(ctx, model);
  return layout(ctx, page, body, { breadcrumbs: [{ label: "Главная", href: "" }, { label: model.title, href: `listings/${model.id}.html` }, { label: "Рекламный комплект", href: page.path }] });
}

function teamMemberCard(ctx, person, index) {
  const path = `team/${person.slug || person.id}.html`;
  const directions = person.directions?.length
    ? person.directions.slice(0, 4)
    : ["Покупка недвижимости", "Продажа недвижимости", "Предварительная оценка"];
  return `<article class="team-card" data-team-member="${esc(person.id)}">
    <a class="team-card__media" href="${ctx.href(path)}">${personPicture(ctx, person, "(max-width: 600px) calc(100vw - 32px), (max-width: 980px) 45vw, 38vw")}</a>
    <div class="team-card__body"><p class="team-card__index">${String(index + 1).padStart(2, "0")} · ${esc(person.city || "Шахты")}</p><h2><a href="${ctx.href(path)}">${esc(person.name)}</a></h2><p class="team-card__role">${esc(person.role)}</p><ul>${directions.map((item) => `<li>${esc(item)}</li>`).join("")}</ul><div class="team-card__contacts"><a href="${esc(person.phoneHref)}" data-analytics="phone_click">${esc(person.phone)}</a>${person.secondaryPhone ? `<a href="${esc(person.secondaryPhoneHref)}" data-analytics="phone_click">${esc(person.secondaryPhone)}</a>` : ""}${person.email ? `<a href="mailto:${esc(person.email)}" data-analytics="email_click">${esc(person.email)}</a>` : ""}${person.maxPhone ? `<span>MAX: ${esc(person.maxPhone)}</span>` : ""}</div><a class="button button--ghost" href="${ctx.href(path)}">Подробнее о специалисте</a></div>
  </article>`;
}

export function renderTeam(ctx) {
  const members = ctx.team.filter((person) => person.verified === true);
  const page = { path: "team/index.html", pageType: "team", person: members.find((person) => person.id === "maria-voronina"), title: "Команда офиса Домиан в Шахтах", description: "Специалисты офиса «Домиан · Шахты на Маяковского»: направления работы, личные страницы и прямые контакты команды.", eyebrow: "Команда офиса", h1: "Специалисты рядом на каждом этапе", lead: "Сначала определяем задачу, затем подключаем нужную экспертизу: от оценки и подготовки объекта до проверки документов и сопровождения сделки.", primaryCta: { label: "Выбрать специалиста", href: "#team-members" }, secondaryCta: { label: "Контакты офиса", href: "contacts.html" }, heroFacts: [`${members.length} ${members.length % 10 === 1 && members.length % 100 !== 11 ? "специалист" : members.length % 10 >= 2 && members.length % 10 <= 4 && !(members.length % 100 >= 12 && members.length % 100 <= 14) ? "специалиста" : "специалистов"}`, "Шахты и соседние территории", "прямые контакты"] };
  const team = `<section class="section section--stone" id="team-members"><div class="container">${sectionHeading({ kicker: "Наша команда", title: "Личное сопровождение без лишних звеньев", intro: "В карточках указаны направления и контакты каждого специалиста. Мария Воронина представлена первой как собственник офиса." })}<div class="team-grid">${members.map((person, index) => teamMemberCard(ctx, person, index)).join("")}</div></div></section>`;
  return layout(ctx, page, `${hero(ctx, page)}${team}${teamLifeSection(ctx)}${leadForm(ctx, { type: "service", title: "Обсудить задачу с командой", text: "Опишите объект или критерии подбора — офис направит обращение профильному специалисту." })}`, { active: "team", breadcrumbs: [{ label: "Главная", href: "" }, { label: "Команда", href: page.path }] });
}

export function renderPerson(ctx, person = ctx.team.find((item) => item.id === "maria-voronina")) {
  if (!person || person.id === "maria-voronina") {
    const maria = person || ctx.team.find((item) => item.id === "maria-voronina");
    const page = { path: "team/maria-voronina.html", pageType: "person", person: maria, title: "Мария Воронина — собственник офиса Домиан в Шахтах", description: "Мария Воронина, собственник офиса «Домиан · Шахты на Маяковского»: подтверждённые контакты и направления недвижимости.", eyebrow: "Собственник офиса", h1: "Мария Воронина", lead: "Прямой контакт офиса «Домиан · Шахты на Маяковского» по вопросам покупки, продажи и предварительной оценки разных типов недвижимости.", primaryCta: { label: "Позвонить Марии", href: ctx.site.phoneHref, event: "phone_click" }, secondaryCta: { label: "Вся команда", href: "team/index.html" }, heroFacts: ["Шахты", "Маяковского 18А", "подтверждённые контакты"] };
    const profile = `<section class="section profile-summary-section"><div class="container profile-summary"><div><p class="eyebrow">Подтверждённые данные</p><h2>Собственник офиса в Шахтах</h2><p>Мария представляет офис на Маяковского и помогает определить следующий шаг по покупке, продаже или оценке недвижимости.</p></div><div><dl class="profile-facts"><div><dt>Офис</dt><dd>${esc(ctx.site.displayName)}</dd></div><div><dt>Телефон</dt><dd><a href="${ctx.site.phoneHref}" data-analytics="phone_click">${esc(ctx.site.phone)}</a></dd></div><div><dt>Email</dt><dd><a href="mailto:${esc(ctx.site.email)}" data-analytics="email_click">${esc(ctx.site.email)}</a></dd></div><div><dt>Город</dt><dd>Шахты</dd></div></dl>${socialLinks(ctx, "social-links social-links--profile")}${profileToolsMenu(ctx, esc(maria.id))}</div></div></section>`;
    const roles = cardsSection(ctx, { kicker: "С чем обратиться", title: "Основные сценарии офиса", intro: "Обсудим вашу задачу и согласуем состав сопровождения на первой встрече.", items: [
      { index: "01", title: "Покупка недвижимости", text: "Квартиры, дома, участки, коммерческие объекты, гаражи и парковка.", href: "services.html" },
      { index: "02", title: "Продажа недвижимости", text: "Предварительный разбор объекта и следующего шага.", href: "sell.html" },
      { index: "03", title: "Предварительная оценка", text: "Характеристики объекта и доступные аналоги без автоматической цены.", href: "valuation.html" }
    ] });
    return layout(ctx, page, `${hero(ctx, page)}${profile}${roles}${leadForm(ctx, { type: "service", title: "Написать в офис", text: "Используйте форму, телефон или email, чтобы передать задачу." })}`, { active: "maria-voronina", breadcrumbs: [{ label: "Главная", href: "" }, { label: "Команда", href: "team/index.html" }, { label: "Мария Воронина", href: page.path }] });
  }

  const path = `team/${person.slug || person.id}.html`;
  const displayName = person.shortName || person.name;
  const nameDative = person.nameDative || "специалисту";
  const nameInstrumental = person.nameInstrumental || "специалистом";
  const nameGenitive = person.nameGenitive || "специалиста";
  const page = { path, pageType: "person", person, title: `${displayName} — ${person.role} | Домиан`, description: `${person.name}: ${person.role.toLowerCase()} в Шахтах и соседних территориях. Направления работы и прямые контакты.`, eyebrow: person.role, h1: person.name, lead: person.lead || "Помощь с анализом и подготовкой объекта, документами, подбором недвижимости и сопровождением сделки.", primaryCta: { label: `Позвонить ${nameDative}`, href: person.phoneHref, event: "phone_click" }, secondaryCta: { label: "Вся команда", href: "team/index.html" }, heroFacts: person.heroFacts || ["квартиры · участки · дома", "строительство", "Шахты и соседние территории"] };
  const secondaryContact = person.secondaryPhone ? `<div><dt>Второй телефон</dt><dd><a href="${esc(person.secondaryPhoneHref)}" data-analytics="phone_click">${esc(person.secondaryPhone)}</a></dd></div>` : "";
  const maxContact = person.maxPhone ? `<div><dt>MAX</dt><dd>${esc(person.maxPhone)}</dd></div>` : "";
  const profile = `<section class="section profile-summary-section"><div class="container profile-summary"><div><p class="eyebrow">Прямой контакт</p><h2>${esc(person.role)}</h2><p>Аналитика объекта, подготовка документов и сопровождение сделки — с одним специалистом.</p></div><div><dl class="profile-facts"><div><dt>Телефон</dt><dd><a href="${esc(person.phoneHref)}" data-analytics="phone_click">${esc(person.phone)}</a></dd></div>${secondaryContact}${maxContact}${person.email ? `<div><dt>Email</dt><dd><a href="mailto:${esc(person.email)}" data-analytics="email_click">${esc(person.email)}</a></dd></div>` : ""}<div><dt>Офис</dt><dd>${esc(person.office)}</dd></div></dl>${profileToolsMenu(ctx, esc(person.id))}</div></div></section>`;
  const directionNotes = {
    "Квартиры": "Подбор, оценка и сопровождение сделки",
    "Земельные участки": "Параметры земли, документы и сделка",
    "Домовладения": "Дом, участок и документы",
    "Дома": "Дом, участок и документы",
    "Строительство": "Проект и условия строительства",
    "Строительство домов": "Проект, участок и условия строительства",
    "Коммерческая недвижимость": "Подбор объекта под задачи бизнеса"
  };
  const expertise = `<section class="section section--stone agent-expertise" id="agent-expertise"><div class="container">${sectionHeading({ kicker: "Работа с недвижимостью", title: "Всё важное — в одном маршруте", intro: `Коротко о направлениях, задачах и территориях работы ${nameGenitive}.` })}<div class="agent-expertise__layout"><div class="agent-direction-grid">${(person.directions || []).map((title, index) => `<article><span>${String(index + 1).padStart(2, "0")}</span><div><h3>${esc(title)}</h3><p>${esc(directionNotes[title] || "Подбор, подготовка и сопровождение сделки")}</p></div></article>`).join("")}</div><div class="agent-skill-panel"><p class="eyebrow">Что беру на себя</p><h3>Подготовка и сопровождение сделки</h3><ul>${(person.skills || []).map((skill) => `<li><span aria-hidden="true">✓</span>${esc(skill)}</li>`).join("")}</ul></div></div><div class="agent-area-strip"><div><p class="eyebrow">География</p><h3>Шахты и рядом</h3></div><ul>${(person.serviceAreas || []).map((area) => `<li>${esc(area)}</li>`).join("")}</ul></div></div></section>`;
  const biography = person.biography?.length ? editorialSection(ctx, { title: "О подходе к работе", items: person.biography.map(item => ({ title: item.title, paragraphs: [item.text] })) }) : "";
  const assignedListings = ctx.listings.filter(item => item.agentId === person.id && item.verified === true && item.status === "available");
  const inventory = assignedListings.length ? `<section class="section" data-agent-listings><div class="container"><div class="section-heading"><div><p class="eyebrow">Предложения специалиста</p><h2>Объекты ${esc(nameGenitive)}</h2></div></div><div class="listing-grid">${assignedListings.map(item => listingCard(ctx, item)).join("")}</div></div></section>` : "";
  return layout(ctx, page, `${hero(ctx, page)}${profile}${expertise}${biography}${inventory}${person.id === "olga-chernenko" ? editorialSection(ctx, { title: "Межевание и кадастровые работы", items: [{ title: "Дом и участок перед сделкой", paragraphs: ["Обсудите документы, границы земли и характеристики построек. Стоимость определяется после изучения исходных сведений."], links: [{ label: "Кадастровые работы в Шахтах и Каменоломнях", href: "kadastrovye-raboty.html" }] }] }) : ""}${leadForm(ctx, { type: "service", kicker: `Связаться с ${nameInstrumental}`, title: `Передать задачу ${nameDative}`, text: "Укажите тип недвижимости, территорию и желаемый результат. Не отправляйте чувствительные документы через форму.", phone: person.phone, phoneHref: person.phoneHref, email: person.email || false, socials: false })}`, { active: person.id, breadcrumbs: [{ label: "Главная", href: "" }, { label: "Команда", href: "team/index.html" }, { label: displayName, href: page.path }] });
}

export function renderContacts(ctx) {
  const page = { path: "contacts.html", pageType: "contact", title: "Контакты — Домиан · Шахты на Маяковского", description: "Телефон, email, адрес и подтверждённые мессенджеры офиса «Домиан · Шахты на Маяковского», собственник Мария Воронина.", eyebrow: "Контакты офиса", h1: "Связаться — просто", lead: "Позвоните или напишите. Для первого разговора достаточно кратко описать задачу.", primaryCta: { label: `Позвонить ${ctx.site.phone}`, href: ctx.site.phoneHref, event: "phone_click" }, secondaryCta: { label: "Написать письмо", href: `mailto:${ctx.site.email}` }, heroFacts: ["Шахты · Маяковского 18А", "Мария Воронина"] };
  const contact = `<section class="section contact-hub"><div class="container contact-hub__layout"><div class="contact-hub__panel"><div><p class="eyebrow">Выберите способ</p><h2>Ответим по вашей задаче</h2></div><div class="contact-actions"><a class="contact-action contact-action--phone" href="${ctx.site.phoneHref}" data-analytics="phone_click"><span>Позвонить</span><strong>${esc(ctx.site.phone)}</strong><small>Самый быстрый способ</small></a><a class="contact-action" href="mailto:${esc(ctx.site.email)}" data-analytics="email_click"><span>Написать письмо</span><strong>${esc(ctx.site.email)}</strong><small>Для краткого описания задачи</small></a></div><div class="contact-meta"><article><span>Адрес офиса</span><strong>${esc(ctx.site.address)}</strong><small>Время визита согласуйте заранее</small></article><article><span>Мессенджеры</span>${socialLinks(ctx, "social-links social-links--contact")}</article></div><div class="contact-brief"><strong>Для начала достаточно</strong><span>тип объекта</span><span>территория</span><span>цель обращения</span></div></div><aside class="contact-owner contact-owner--card">${ownerPortrait(ctx, "compact")}<div><p class="eyebrow">Ваш контакт</p><h3>Мария Воронина</h3><span>Собственник офиса</span></div></aside></div></section>`;
  const gallery = `<section class="section section--stone office-gallery"><div class="container"><div class="section-heading"><div><p class="eyebrow">Офис на Маяковского</p><h2>Можно обсудить всё лично</h2></div><p>Перед визитом согласуйте время по телефону.</p></div><div class="office-gallery__grid"><figure class="office-gallery__item office-gallery__item--wide">${officeImage(ctx, "office-interior", "Светлый интерьер офиса Домиан в Шахтах", { className: "office-photo", sizes: "(max-width: 760px) 82vw, 58vw" })}<figcaption>Рабочее пространство</figcaption></figure><figure class="office-gallery__item office-gallery__item--narrow">${officeImage(ctx, "office-waiting-area", "Зона ожидания в офисе Домиан", { className: "office-photo", sizes: "(max-width: 760px) 82vw, 42vw" })}<figcaption>Зона ожидания</figcaption></figure><figure class="office-gallery__item office-gallery__item--narrow">${officeImage(ctx, "office-staircase", "Лестница и история команды в офисе Домиан", { className: "office-photo", sizes: "(max-width: 760px) 82vw, 42vw" })}<figcaption>История команды</figcaption></figure><figure class="office-gallery__item office-gallery__item--wide">${officeImage(ctx, "office-facade", "Фасад офиса Домиан по адресу улица Маяковского 18А", { className: "office-photo", sizes: "(max-width: 760px) 82vw, 58vw" })}<figcaption>Маяковского, 18А</figcaption></figure></div></div></section>`;
  return layout(ctx, page, `${hero(ctx, page)}${contact}${officeLinksSection(ctx)}${gallery}`, { active: "contacts", breadcrumbs: [{ label: "Главная", href: "" }, { label: "Контакты", href: page.path }] });
}

export function renderLegalPage(ctx, path) {
  const { h1, label, description } = legalPages[path];
  const page = { path, pageType: "legal", title: `${label} — ${ctx.site.displayName}`, description, h1 };
  const { fragment, revision } = legalDocument(ctx, path);
  const body = `<section class="legal-hero"><div class="container"><h1>${esc(h1)}</h1><p>${esc(revision)}</p></div></section><article class="legal-content container">${fragment}<nav class="legal-links" aria-label="Юридические документы">${legalLinks(ctx)}</nav></article>`;
  return layout(ctx, page, body, { breadcrumbs: [{ label: "Главная", href: "/" }, { label, href: path }] });
}

export function renderThanks(ctx) {
  const page = { path: "thanks.html", pageType: "thanks", title: "Статус обращения — Домиан Шахты", description: "Информация об отправке обращения в офис Домиан в Шахтах и прямые контакты.", h1: "Обращение" };
  const body = `<section class="status-page"><div class="container status-card"><span class="status-code">i</span><p class="eyebrow">Статус обращения</p><h1 data-thanks-title>Обращение</h1><p data-thanks-message>Подтверждение отправки доступно только после ответа сервиса. Если вы хотите связаться с офисом, используйте прямые контакты.</p><a class="text-link" href="${ctx.site.phoneHref}" data-analytics="phone_click">${esc(ctx.site.phone)}</a><div class="hero-actions"><a class="button button--primary" href="${ctx.href("")}">На главную</a><a class="button button--ghost" href="${ctx.href("contacts.html")}">Контакты офиса</a></div></div></section>`;
  return layout(ctx, page, body);
}

export function render404(ctx) {
  const page = { path: "404.html", pageType: "error", title: "Страница не найдена — Домиан Шахты", description: "Запрошенная страница офиса «Домиан · Шахты на Маяковского» не найдена. Перейдите на главную или к видам недвижимости.", h1: "Страница не найдена" };
  const body = `<section class="status-page"><div class="container status-card"><span class="status-code">404</span><p class="eyebrow">Такой страницы нет</p><h1>Вернёмся к выбору недвижимости</h1><p>Ссылка могла измениться. Перейдите на главную, к видам недвижимости или свяжитесь с офисом.</p><div class="hero-actions"><a class="button button--primary" href="${ctx.href("")}">На главную</a><a class="button button--ghost" href="${ctx.href("apartments.html")}">Виды недвижимости</a></div><a class="text-link" href="${ctx.site.phoneHref}">${esc(ctx.site.phone)} ↗</a></div></section>`;
  return layout(ctx, page, body);
}

export { esc };
