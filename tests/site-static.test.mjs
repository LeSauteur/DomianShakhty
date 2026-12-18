import { assertPublishedInventory, assertMediaIntegrity } from './helpers/catalog-integrity.mjs';
import assert from "node:assert/strict";
import { mapDistricts } from "../src/map-geography.mjs";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createContext, esc, renderHome, renderLocation, renderLegalPage } from "../src/templates.mjs";

const root = path.resolve("dist");
const config = JSON.parse(fs.readFileSync("site.config.json", "utf8"));

function read(file) { return fs.readFileSync(path.join(root, file), "utf8"); }

test("production publishes indexable pages and required files", () => {
  assert.equal(config.productionOrigin, "https://xn--80aakqtid1b0a2a0b.xn--p1ai");
  assert.doesNotMatch(read("robots.txt"), /Disallow:\s*\//u);
  assert.ok(read("robots.txt").includes(`Sitemap: ${config.productionOrigin}/sitemap.xml`));
  assert.ok(read("sitemap.xml").includes(`<loc>${config.productionOrigin}/</loc>`));
  assert.doesNotMatch(read("sitemap.xml"), /(?:404|thanks)\.html/u);
  assert.match(read("index.html"), /name="robots" content="index,follow"/u);
  assert.ok(read("index.html").includes(`rel="canonical" href="${config.productionOrigin}/"`));
  assert.match(read("404.html"), /name="robots" content="noindex,follow"/u);
  assert.match(read("thanks.html"), /name="robots" content="noindex,follow"/u);
  assert.doesNotMatch(read("thanks.html"), /Ваше обращение отправлено/u);
  for (const file of [".nojekyll", "favicon.ico", "manifest.webmanifest", "assets/icons/favicon.svg", "assets/icons/apple-touch-icon.png"]) assert.ok(fs.existsSync(path.join(root, file)), file);
});

test("sitemap breadcrumbs use the root, visible intermediate links and the canonical page", () => {
  const urls = [...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/gu)];
  let chains = 0;
  for (const [, url] of urls) {
    const pathname = new URL(url).pathname;
    const html = read(pathname.endsWith("/") ? `${pathname.slice(1)}index.html` : pathname.slice(1));
    const canonical = html.match(/<link rel="canonical" href="([^"]+)">/u)?.[1];
    assert.equal(canonical, url);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/u)[1]);
    const chain = schema["@graph"].find(item => item["@type"] === "BreadcrumbList");
    const nav = html.match(/<nav class="breadcrumbs container"[^>]*>(.*?)<\/nav>/u)?.[1];
    assert.equal(Boolean(chain), Boolean(nav), url);
    if (!chain) continue;

    chains++;
    const links = [...nav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/gu)];
    const currentPage = nav.match(/<span aria-current="page">([^<]+)<\/span>/u)?.[1];
    const items = chain.itemListElement;
    assert.equal(items[0].name, "Главная", url);
    assert.equal(items[0].item, new URL("/", canonical).href, url);
    assert.deepEqual(items.map(item => item.item), [...links.map(([, href]) => new URL(href, canonical).href), canonical], url);
    assert.deepEqual(items.map(item => esc(item.name)), [...links.map(([, , label]) => label), currentPage], url);
    assert.deepEqual(items.map(item => item.position), items.map((_, index) => index + 1), url);
  }
  assert.ok(chains > 0);
});

test("all generated phone forms keep personal and hidden fields disabled until submission is initialized", () => {
  const expectedFields = {
    home: "botcheck goal message phone privacy_consent property_type requestBudget requestLocation requestType service territory",
    lead: "botcheck goal market message name phone privacy_consent property_type service territory",
    viewing: "botcheck goal listing_id listing_request market message phone privacy_consent property_type service territory viewing_date viewing_time",
    alert: "botcheck goal market message name notify_budget phone privacy_consent property_type service territory",
    preview: "botcheck goal message name phone privacy_consent property_type service territory",
  };
  const counts = { home: 0, lead: 0, viewing: 0, alert: 0, preview: 0 };
  for (const file of fs.readdirSync(root, { recursive: true }).filter(file => file.endsWith(".html"))) {
    for (const [, attributes, form] of read(file).matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gu)) {
      if (!/\bdata-lead-form\b/u.test(attributes) && !/<input\b[^>]*\b(?:name="phone"|type="tel")/u.test(form)) continue;
      const family = attributes.includes("data-viewing-form") ? "viewing"
        : attributes.includes("data-catalog-alert") ? "alert"
        : attributes.includes("data-home-request-builder") ? "home"
        : attributes.includes('data-source-cta="evening-home"') ? "preview" : "lead";
      counts[family]++;
      assert.match(attributes, /\bdata-lead-form\b/u, file);
      assert.match(attributes, /\bmethod="post"/u, file);
      assert.doesNotMatch(attributes, /\baction=/u, file);
      const fieldset = form.match(/<fieldset data-lead-fields disabled>([\s\S]+)<\/fieldset>/u);
      assert.ok(fieldset, file);
      const outside = form.replace(fieldset[0], "");
      assert.doesNotMatch(outside, /<(?:input|select|textarea|button|fieldset)\b/u, file);
      assert.match(outside, /<p data-lead-fallback>/u, file);
      assert.doesNotMatch(fieldset[1], /^\s*<legend\b/u, file);
      const names = [...fieldset[1].matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"/gu)]
        .map(([, name]) => name).sort();
      assert.deepEqual(names, (expectedFields[family] + (attributes.includes("data-guide-topic") ? " guide_topic" : "")).split(" ").sort(), file);
      const consent = fieldset[1].match(/<input\b[^>]*\bname="privacy_consent"[^>]*>/u)?.[0];
      assert.match(consent, /\brequired\b/u, file);
      assert.doesNotMatch(consent, /\bchecked\b/u, file);
      assert.match(fieldset[1], /<button\b[^>]*\btype="submit"/u, file);
      if (family === "viewing") {
        assert.match(outside, /href="\/contacts\.html"[^>]*>[^<]+<\/a> · Код /u, file);
        assert.doesNotMatch(outside, /tel:/u, file);
      } else if (family === "preview") {
        assert.match(read(file), /class="contact__phone" href="tel:/u, file);
      } else {
        assert.ok(outside.includes(`href="${config.phoneHref}"`), file);
      }
    }
  }
  assert.equal(counts.preview, 1);
  if (config.web3formsAccessKey) {
    assert.equal(counts.home, 1);
    assert.ok(counts.lead > 0 && counts.alert > 0);
    assert.equal(counts.viewing, fs.readdirSync(path.join(root, "listings")).filter(file => file.endsWith(".html")).length);
  } else {
    assert.deepEqual(counts, { home: 0, lead: 0, viewing: 0, alert: 0, preview: 1 });
  }
});

test("critical styles and scripts use one content-derived cache version", () => {
  const html = read("index.html");
  const versions = [...html.matchAll(/(?:site\.css|site-config\.js|attribution\.js|site\.js|form-handler\.js)\?v=([a-f0-9]{12})/gu)]
    .map((match) => match[1]);
  assert.equal(versions.length, 5);
  assert.equal(new Set(versions).size, 1);
});

for (const ga4Id of [null, "G-TEST123456"]) for (const metrikaId of [null, 12345678]) {
  test(`privacy policy matches GA4=${Boolean(ga4Id)} and Metrika=${Boolean(metrikaId)}`, () => {
    for (const web3formsAccessKey of [null, "test-only-placeholder"]) {
      const ctx = createContext({ ...config, ga4Id, metrikaId, web3formsAccessKey }, { locations: [], team: [] });
      const html = renderLegalPage(ctx, "privacy.html");
      const section = (heading) => html.match(new RegExp(`<h2>${heading}</h2>([\\s\\S]+?)</section>`, "u"))?.[1];
      const analytics = section("8. Веб-аналитика и технологии хранения");
      const external = section("7. Web3Forms и передача обработчикам");
      assert.ok(analytics);
      assert.ok(external);
      assert.equal(analytics.includes("Google Analytics 4"), Boolean(ga4Id));
      assert.equal(analytics.includes("Яндекс Метрика"), Boolean(metrikaId));
      assert.equal(external.includes("https://api.web3forms.com/submit"), Boolean(web3formsAccessKey));
      if (ga4Id || metrikaId) {
        assert.match(analytics, /только после отдельного согласия/u);
        assert.match(analytics, /Содержимое форм в события аналитики не передаётся/u);
        const cookies = renderLegalPage(ctx, "cookies.html");
        assert.match(cookies, /Аналитические cookie и идентификаторы могут использоваться.*после отдельного согласия/u);
        assert.match(cookies, /Отказ не мешает пользоваться сайтом/u);
      } else {
        assert.match(analytics, /Счётчики аналитики сейчас не подключены/u);
      }
    }
  });
}

test("unverified inventory and builders never enter public feeds", () => {
  for (const file of ["assets/data/listings.json", "assets/data/projects.json", "assets/data/builders.json"]) {
    const items = JSON.parse(read(file));
    assert.ok(Array.isArray(items));
    assert.ok(items.every((item) => item.verified === true));
  }
});

test("showcase stays separate from real inventory and contains no fabricated offer data", () => {
  const showcase = JSON.parse(fs.readFileSync("src/data/showcase.json", "utf8"));
  assert.ok(showcase.length >= 8 && showcase.length <= 12);
  assert.deepEqual(new Set(showcase.map((item) => item.category)), new Set(["apartment-secondary", "apartment-newbuild", "new-house", "secondary-house", "builder-house", "land", "commercial", "garage-parking"]));
  for (const item of showcase) {
    for (const forbidden of ["price", "address", "area", "rooms", "floors", "landArea", "verified"]) {
      assert.equal(Object.hasOwn(item, forbidden), false, `${item.id} must not contain ${forbidden}`);
    }
    assert.equal(Object.hasOwn(item, "status"), false, `${item.id} must not carry a promotional disclaimer badge`);
  }
  assert.deepEqual(JSON.parse(read("assets/data/showcase.json")), showcase);
  assert.doesNotMatch(read("index.html"), /data-showcase-card|data-showcase-filters/u);
  assert.doesNotMatch(read("index.html"), /"@type":"(?:Product|Offer)"/u);
});

test("territories use the owner-approved order everywhere", () => {
  const expected = ["Шахты", "Каменоломни", "Новошахтинск", "Аюта", "Красный Сулин"];
  const locations = JSON.parse(fs.readFileSync("src/data/locations.json", "utf8"));
  assert.deepEqual(config.serviceAreas, expected);
  assert.deepEqual(locations.map((item) => item.name), expected);
  const home = read("index.html");
  const positions = expected.map((name) => home.indexOf(`<strong>${name}</strong>`));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, positions.slice().sort((a, b) => a - b));
  assert.equal((home.match(/class="home-location-card"/gu) || []).length, 5);
  for (const key of ["regional-apartment-street", "kamenolomni-entry-sign", "novoshakhtinsk-entry-sign", "ayuta-entry-sign", "krasny-sulin-entry-sign"]) {
    assert.match(home, new RegExp(`data-editorial-image="${key}"`, "u"), key);
  }
  assert.match(home, /data-editorial-image="shakhty-brand-soft-daylight"/u);
});

test("homepage hero exposes real territory links from central data", () => {
  const locations = JSON.parse(fs.readFileSync("src/data/locations.json", "utf8"));
  const home = read("index.html");
  const heroLinks = home.match(/<nav class="hero-locations"[\s\S]*?<\/nav>/u)?.[0] || "";
  for (const location of locations) {
    assert.match(heroLinks, new RegExp(`href="/locations/${location.slug}\\.html">${location.name}</a>`, "u"));
  }
  assert.equal((heroLinks.match(/<a /gu) || []).length, locations.length);
});

test("two-level navigation publishes the full desktop and mobile contract", () => {
  const home = read("index.html");
  assert.match(home, /class="utility-nav"/u);
  assert.match(home, /class="category-nav"/u);
  for (const label of ["Города и районы", "Полезные статьи", "О компании", "Контакты", "Квартиры", "Дома", "Участки", "Новостройки", "Коммерция", "Гаражи и парковка", "Услуги"]) {
    assert.match(home, new RegExp(label, "u"));
  }
  for (const route of ["apartments.html", "secondary-apartments.html", "newbuilds.html", "houses.html", "secondary-houses.html", "construction.html", "builder-houses.html", "lands.html", "commercial.html", "garages-parking.html", "sell.html", "valuation.html", "mortgage.html", "team/", "team/maria-voronina.html", "team/olga-chernenko.html", "contacts.html", "details.html"]) {
    assert.match(home, new RegExp(`href="/${route.replace(".", "\\.")}`, "u"), route);
  }
  assert.doesNotMatch(home, />Аренда</u);
  assert.match(home, /<summary aria-expanded="false"/u);
});

test("all five location pages contain useful search, editorial content, guides, FAQ and a preserved territory", () => {
  const locations = JSON.parse(fs.readFileSync("src/data/locations.json", "utf8"));
  const content = JSON.parse(fs.readFileSync("src/data/location-content.json", "utf8"));
  assert.equal(locations.length, 5);
  for (const location of locations) {
    const html = read(`locations/${location.slug}.html`);
    const articleText = [content[location.slug].articleTitle, content[location.slug].articleIntro, ...content[location.slug].sections.flatMap((section) => [section.title, ...section.paragraphs, ...(section.checklist || [])])].join(" ");
    assert.ok(articleText.length >= 5000 && articleText.length <= 8000, `${location.slug} editorial length`);
    assert.equal(content[location.slug].sections.length, location.slug === "kamenolomni" ? 7 : 6);
    assert.equal(content[location.slug].relatedGuides.length, 3);
    assert.ok(content[location.slug].faq.length >= 5 && content[location.slug].faq.length <= 7);
    assert.match(html, new RegExp(`<h1>${location.slug === "kamenolomni" ? "Купить дом в Каменоломнях" : `Недвижимость в ${location.namePrepositional}`}</h1>`, "u"));
    assert.match(html, /data-location-search/u);
    assert.match(html, /name="type"/u);
    assert.match(html, /name="priceMin"/u);
    assert.match(html, /name="priceMax"/u);
    assert.match(html, /data-lead-form/u);
    assert.match(html, /id="lead-form-section"[\s\S]*mailto:/u);
    assert.equal((html.match(/class="location-guides__grid"/gu) || []).length, 1);
    assert.equal((html.match(/<details><summary>/gu) || []).length, content[location.slug].faq.length);
  }
  assert.match(read("locations/kamenolomni.html"), /data-search-scope="local"[\s\S]*data-listing-id="dom-chistovaya-kamenolomni"/u);
  assert.match(read("locations/kamenolomni.html"), /data-nearby-section[\s\S]*data-listing-id="shk-a02-budget-1k"/u);
  assert.match(read("locations/shakhty.html"), /data-search-scope="nearby"[\s\S]*data-listing-id="dom-chistovaya-kamenolomni"/u);
});

test("rendered nearby cards follow the configured neighbor order", () => {
  const readSource = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
  const locations = readSource("src/data/locations.json");
  const ayuta = locations.find((item) => item.slug === "ayutinskiy");
  const baseListing = readSource("src/data/listings.json")[0];
  const data = {
    locations,
    locationContent: readSource("src/data/location-content.json"),
    guides: readSource("src/data/guides.json"),
    pages: readSource("src/data/pages.json"),
    projects: readSource("src/data/projects.json"),
    builders: readSource("src/data/builders.json"),
    team: readSource("src/data/team.json"),
    showcase: readSource("src/data/showcase.json"),
    listings: [
      { ...baseListing, id: "kamen-first-in-source", location: "kamenolomni", address: "Каменоломни" },
      { ...baseListing, id: "shakhty-second-in-source", location: "shakhty", address: "Шахты" }
    ]
  };
  const html = renderLocation(createContext(config, data), ayuta);
  const nearby = html.match(/<div class="location-nearby"[\s\S]*?<\/section>/u)?.[0] || "";
  const shakhtyPosition = nearby.indexOf('data-listing-id="shakhty-second-in-source"');
  const kamenolomniPosition = nearby.indexOf('data-listing-id="kamen-first-in-source"');
  assert.ok(shakhtyPosition >= 0 && kamenolomniPosition >= 0);
  assert.ok(shakhtyPosition < kamenolomniPosition, "Shakhty must render before Kamenolomni for Ayuta");
});

test("runtime config and search verification match configured services", () => {
  const source = read("assets/js/site-config.js");
  assert.ok(source.includes(`"metrikaId":${JSON.stringify(config.metrikaId)}`));
  assert.ok(source.includes(`"ga4Id":${JSON.stringify(config.ga4Id)}`));
  assert.ok(source.includes(`"web3formsAccessKey":${JSON.stringify(config.web3formsAccessKey)}`));
  assert.match(read("index.html"), /<meta name="yandex-verification" content="33fe62fd5bdcd26a">/u);
  assert.equal(read("googlea9952ce6911e1672.html"), "google-site-verification: googlea9952ce6911e1672.html");
});

test("confirmed social channels and Maria's responsive portrait are published from central data", () => {
  assert.deepEqual(config.socials, {
    telegram: "https://t.me/MariyaVoronina87",
    max: "https://max.ru/u/f9LHodD0cOIKT6pyYpEr_SpFY0ZcDT9BWF4LEwhkoft3td7dLbNOySNW-RA"
  });
  const home = read("index.html");
  for (const [channel, href] of Object.entries(config.socials)) {
    const htmlHref = href.replaceAll("&", "&amp;");
    assert.match(home, new RegExp(`href="${htmlHref.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}"[^>]+data-analytics="${channel}_click"`, "u"));
  }
  const contacts = read("contacts.html");
  assert.match(contacts, /<picture><source type="image\/webp" srcset="[^"]+360w,[^"]+640w,[^"]+960w"/u);
  assert.match(contacts, /<img[^>]+width="640" height="800"[^>]+alt="Мария Воронина/u);
  for (const width of [360, 640, 960]) {
    assert.ok(fs.existsSync(path.join(root, `assets/images/maria-voronina-${width}.webp`)));
  }
  assert.ok(fs.existsSync(path.join(root, "assets/images/maria-voronina-original.png")));
  assert.doesNotMatch(home, /qr[-_ ]?code|mariyavoronina87/u);
  assert.doesNotMatch(home, /whatsapp|wa\.me/iu);
});

test("public output omits removed social channels and uses the updated review status label", () => {
  const publicTextFiles = fs.readdirSync(root, { recursive: true })
    .filter((file) => /\.(?:html|js|json|xml|txt)$/u.test(file));
  for (const file of publicTextFiles) {
    const contents = read(file);
    const contactContents = contents.replace(/<div class="listing-share"[\s\S]*?<\/div>/gu, "");
    assert.doesNotMatch(contactContents, /whatsapp|wa\.me/iu, file);
    assert.doesNotMatch(contents, /instagram|instagram\.com/iu, file);
    assert.doesNotMatch(contents, /Требует проверки/iu, file);
  }
  assert.match(read("newbuilds.html"), /Наличие уточняется/u);
});

test("team page keeps the owner first and publishes both agent profiles", () => {
  const team = read("team/index.html");
  const home = read("index.html");
  assert.match(home, /<h2>Мария Воронина — собственник офиса<\/h2>/u);
  assert.match(home, /Ольга Черненко — агент по продаже недвижимости и кадастровый инженер/u);
  assert.doesNotMatch(home, /<h2>Мария Воронина и Ольга Черненко<\/h2>/u);
  const mariaPosition = team.indexOf('data-team-member="maria-voronina"');
  const olgaPosition = team.indexOf('data-team-member="olga-chernenko"');
  assert.ok(mariaPosition >= 0 && olgaPosition > mariaPosition);
  assert.match(team, /Черненко Ольга Васильевна/u);
  assert.match(team, /Кадастровый инженер · агент по продаже недвижимости/u);
  assert.match(team, /\+7-988-589-59-02/u);
  assert.match(team, /olyaka2004@yandex\.ru/u);
  assert.match(team, /MAX: \+7-988-589-59-02/u);
  const profile = read("team/olga-chernenko.html");
  for (const text of ["Профессиональная оценка объекта", "Подготовка объекта к продаже", "Проверка и сопровождение покупателей", "Октябрьский сельский район"]) assert.match(profile, new RegExp(text, "u"));
  assert.match(profile, /olga-chernenko-(?:360|640|960)\.webp/u);
  assert.match(profile, /class="hero-agent"/u);
  assert.doesNotMatch(profile, /data-editorial-image="client-meeting"/u);
  assert.equal((profile.match(/class="agent-direction-grid"/gu) || []).length, 1);
  assert.equal((profile.match(/class="agent-skill-panel"/gu) || []).length, 1);
  const olgaLead = profile.match(/<section class="lead-section"[\s\S]*?<\/section>/u)?.[0] || "";
  assert.match(olgaLead, /tel:\+79885895902/u);
  assert.match(olgaLead, /mailto:olyaka2004@yandex\.ru/u);
  assert.match(olgaLead, /Связаться с Ольгой/u);
  assert.doesNotMatch(olgaLead, /Babushkina_Mariya\.10@mail\.ru/u);
  const listing = read("listings/shk-a01-studio-olymp.html");
  assert.match(listing, /tel:\+79188504488/u);
  assert.match(listing, /mailto:Babushkina_Mariya\.10@mail\.ru/u);
  assert.doesNotMatch(listing, /mailto:olyaka2004@yandex\.ru/u);
  for (const width of [360, 640, 960]) assert.ok(fs.existsSync(path.join(root, `assets/images/olga-chernenko-${width}.webp`)));


});

test("legal details are confined to the details page", () => {
  const bankAccount = config.bank.account;
  const pages = [];
  function visit(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(target);
      else if (entry.name.endsWith(".html") && ![config.googleVerification?.file, config.yandexVerification?.file].includes(path.relative(root, target).replaceAll("\\", "/"))) pages.push(target);
    }
  }
  visit(root);
  const containing = pages.filter((file) => fs.readFileSync(file, "utf8").includes(bankAccount));
  assert.deepEqual(containing.map((file) => path.relative(root, file).replaceAll("\\", "/")), ["details.html"]);
});

test("every generated page has exactly one h1", () => {
  const pages = [];
  function visit(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(target);
      else if (entry.name.endsWith(".html") && ![config.googleVerification?.file, config.yandexVerification?.file].includes(path.relative(root, target).replaceAll("\\", "/"))) pages.push(target);
    }
  }
  visit(root);
  for (const file of pages) {
    assert.equal((fs.readFileSync(file, "utf8").match(/<h1\b/giu) || []).length, 1, path.relative(root, file));
  }
});

test("all core property directions have useful public pages and navigation entry points", () => {
  const required = [
    "apartments.html", "secondary-apartments.html", "new-build-apartments.html",
    "houses.html", "construction.html", "secondary-houses.html", "builder-houses.html",
    "lands.html", "commercial.html", "garages-parking.html"
  ];
  required.forEach((file) => assert.ok(fs.existsSync(path.join(root, file)), `${file} must exist`));
  const home = read("index.html");
  for (const label of ["Квартиры", "Дома", "Участки", "Коммерческая недвижимость", "Гаражи и парковка"]) {
    assert.match(home, new RegExp(`mobile-drawer__group[\\s\\S]*${label}`, "u"));
  }
  assert.match(home, /<h1>Недвижимость в Шахтах<\/h1>/u);
  assert.match(home, /Вторичный рынок и новостройки/u);
  assert.ok(home.indexOf('data-home-section="buyer-paths"') < home.indexOf('data-home-section="construction"'), "buyer directions must appear before construction");
});

test("homepage uses the editorial composition with catalog offers", () => {
  const home = read("index.html");
  assert.equal((home.match(/<section\b/gu) || []).length, 18);
  assert.equal((home.match(/class="home-property-card"/gu) || []).length, 0);
  assert.match(home, /<h1>Недвижимость в Шахтах<\/h1>/u);
  assert.match(home, /href="#hot-offers">Смотреть объекты</u);
  assert.match(home, /Получить индивидуальную подборку/u);
  assert.match(home, /Продать недвижимость/u);
  assert.doesNotMatch(home, /class="new-homes-feature"/u);
  assert.match(home, /id="hot-offers"/u);
  assert.equal((home.match(/class="listing-card"/gu) || []).length, 13);
  assert.doesNotMatch(home, /Объект (?:офиса|из обзора рынка)/u);
  assert.doesNotMatch(home, /Подтверждённый объект/u);
  assert.doesNotMatch(home, /data-mortgage-calculator/u);
  assert.match(home, /data-home-request-builder/u);
  assert.match(home, /data-lead-compact/u);
  assert.match(home, /mailto:Babushkina_Mariya\.10@mail\.ru/u);
  assert.match(home, /data-district-map/u);
  assert.equal((home.match(/class="district-map__pin /gu) || []).length, mapDistricts.length);
  assert.match(home, /district-map__office/u);
  assert.doesNotMatch(home, /main-hero-[^" ]*\.webp/u);
  assert.doesNotMatch(home, /apartment-building-(?:640|960)\.webp/u);
  const officeSection = home.match(/<section class="section owner-section home-office"[\s\S]*?<\/section>/u)?.[0] || "";
  assert.match(officeSection, /class="owner-portrait"/u);
  assert.match(officeSection, /maria-voronina-960\.webp/u);
  assert.doesNotMatch(officeSection, /assets\/images\/office\/office-interior/u);
  const order = ["quick-search", "new-objects", "newbuilds", "buyer-paths", "construction", "specials", "reviews", "services", "process", "rules", "team", "team-life", "seller", "locations", "expertise", "faq", "request"].map((name) => home.indexOf(`data-home-section="${name}"`));
  assert.ok(order.every((position) => position >= 0));
  assert.deepEqual(order, order.slice().sort((a, b) => a - b));
});

test("editorial image pack is complete and mapped to the intended blocks", () => {
  const establishedVariants = {
    "main-hero": [720, 1200], "main-hero-mobile": [600],
    "apartments-editorial": [640, 960], "modern-house": [640, 960],
    "land-plots": [640, 960], "mortgage-housing": [720, 1200],
    "sale-interior": [720, 1200], "new-buildings": [640, 960],
    "secondary-apartment": [640, 960], "commercial-space": [640, 960],
    "family-house": [640, 960], "real-land-plot": [720, 1200],
    "neighborhood": [720, 1200], "sell-property-cta": [960, 1440],
    "house-dark-cta": [960, 1440], "architecture-detail": [480, 800],
    "apartment-block-neighborhood": [640, 960]
  };
  const newVariants = {
    "garage-row": [640, 960],
    "novoshakhtinsk-entry-sign": [640, 960],
    "apartment-open-plan": [640, 960],
    "land-plot-izhs": [640, 960],
    "ayuta-entry-sign": [640, 960],
    "regional-apartment-street": [640, 960],
    "residential-parking": [640, 960],
    "detached-brick-house": [640, 960],
    "warehouse-loading-yard": [640, 960],
    "krasny-sulin-entry-sign": [640, 960],
    "kamenolomni-entry-sign": [640, 960],
    "commercial-street-retail": [640, 960],
    "ayuta-railway-station": [640, 960],
    "secondary-houses-street": [640, 960],
    "neighborhood-private-sector": [640, 960],
    "shakhty-brand-soft-daylight": [720, 1200, 1672]
  };
  for (const [key, widths] of Object.entries({ ...establishedVariants, ...newVariants })) {
    for (const width of widths) assert.ok(fs.existsSync(path.join(root, "assets/images/editorial/" + key + "-" + width + ".webp")), key + "-" + width);
  }
  const allHtml = fs.readdirSync(root, { recursive: true }).filter((file) => file.endsWith(".html")).map((file) => read(file)).join("\n");
  for (const key of Object.keys(newVariants)) assert.match(allHtml, new RegExp("assets/images/editorial/" + key + "-", "u"), key);
  assert.doesNotMatch(allHtml, /(?:real_estate_series|new)\/.*\.png/u);
  assert.match(read("apartments.html"), /apartment-open-plan-960\.webp/u);
  assert.match(read("construction.html"), /modern-house-960\.webp/u);
  assert.match(read("secondary-houses.html"), /secondary-houses-street-960\.webp/u);
  assert.match(read("lands.html"), /land-plot-izhs-960\.webp/u);
  assert.match(read("new-build-apartments.html"), /new-buildings-960\.webp/u);
  assert.match(read("secondary-apartments.html"), /secondary-apartment-960\.webp/u);
  assert.match(read("commercial.html"), /commercial-street-retail-960\.webp/u);
  assert.match(read("garages-parking.html"), /residential-parking-960\.webp/u);
  assert.match(read("houses.html"), /family-house-960\.webp/u);
  assert.match(read("lands.html"), /real-land-plot-1200\.webp/u);
  assert.match(read("mortgage.html"), /mortgage-housing-1200\.webp/u);
  assert.match(read("sell.html"), /sale-interior-1200\.webp/u);
  assert.match(read("guides/index.html"), /architecture-detail-800\.webp/u);
  assert.match(read("construction.html"), /assets\/images\/construction-projects\//u);
  assert.match(read("index.html"), /shakhty-brand-soft-daylight-1672\.webp/u);
  assert.match(read("index.html"), /sell-property-cta-1440\.webp/u);
});

test("affected pages use responsive dimensions and loading priorities", () => {
  for (const file of ["index.html", "apartments.html", "construction.html", "lands.html", "new-build-apartments.html", "secondary-apartments.html", "commercial.html", "houses.html", "mortgage.html", "sell.html", "guides/index.html"]) {
    const html = read(file);
    assert.match(html, /<picture[\s\S]*?<source[^>]+srcset="[^"]+ [0-9]+w[^"]*"[^>]*>[^<]*<img[^>]+width="[0-9]+" height="[0-9]+"/u, file);
  }
  assert.match(read("index.html"), /class="district-map__geometry"/u);
  assert.match(read("construction.html"), /modern-house-960\.webp[^>]+[^>]*loading="eager"[^>]+fetchpriority="high"/u);
  assert.match(read("commercial.html"), /commercial-street-retail-960\.webp[^>]+[^>]*loading="eager"[^>]+fetchpriority="high"/u);
  assert.match(read("garages-parking.html"), /residential-parking-960\.webp[^>]+[^>]*loading="eager"[^>]+fetchpriority="high"/u);
  assert.match(read("index.html"), /sell-property-cta-1440\.webp[^>]+loading="lazy"/u);
  assert.match(read("index.html"), /regional-apartment-street-960\.webp[^>]+loading="lazy"/u);
});

test("secondary apartment imagery includes a sharp desktop source", () => {
  const html = read("secondary-apartments.html");
  assert.match(html, /secondary-apartment-interior-640\.webp 640w,[^"]+secondary-apartment-interior-960\.webp 960w,[^"]+secondary-apartment-interior-1440\.webp 1440w/u);
  assert.match(html, /<img[^>]+secondary-apartment-interior-1440\.webp[^>]+width="1440" height="1080"/u);
  for (const width of [640, 960, 1440]) {
    assert.ok(fs.existsSync(path.join(root, `assets/images/editorial/secondary-apartment-interior-${width}.webp`)));
    assert.equal(fs.existsSync(path.join(root, `assets/images/editorial/apartment-interior-${width}.webp`)), false);
  }
});

test("direction pages remain honest and expose configured forms and direct contacts", () => {
  const pages = JSON.parse(fs.readFileSync("src/data/pages.json", "utf8"));
  for (const page of pages) {
    const html = read(page.path);
    assert.doesNotMatch(html, /"@type":"(?:Product|Offer|AggregateRating|Review)"/u, page.path);
    assert.match(html, /data-lead-form/u, page.path);
    assert.match(html, /id="lead-form-section"[\s\S]*mailto:/u, page.path);
  }
  for (const file of ["garages-parking.html"]) {
    assert.doesNotMatch(read(file), /class="listing-card/u);
    assert.match(read(file), /class="catalog-honesty"/u);
  }
  const allHtml = fs.readdirSync(root, { recursive: true }).filter((file) => file.endsWith(".html")).map((file) => read(file)).join("\n");
  assert.doesNotMatch(allHtml, /(?:не объект продажи|не является объектом продажи|иллюстративный характер|промо[ -]?объект|демонстрационными объектами|не продаваемую квартиру)/iu);
});

test("unconfirmed authorship and construction-company claims are absent", () => {
  const publicSource = `${fs.readFileSync("src/templates.mjs", "utf8")}\n${fs.readFileSync("src/data/pages.json", "utf8")}`;
  assert.doesNotMatch(publicSource, /Редактор:\s*Мария Воронина/u);
  assert.doesNotMatch(publicSource, /editor:\s*\{[^}]*Мария/u);
  assert.doesNotMatch(publicSource, /(?:мы|офис|агентство)\s+(?:сами\s+)?строим\s+дома/iu);
  for (const guide of fs.readdirSync(path.join(root, "guides")).filter((name) => name.endsWith(".html"))) {
    const html = read(`guides/${guide}`);
    assert.doesNotMatch(html, /Редактор:\s*Мария Воронина/u);
    assert.doesNotMatch(html, /Подготовлено на основе открытых источников|Информационный материал · условия рынка могут меняться/u);
  }
});

test("listing schema expands types without breaking legacy values", () => {
  const schema = JSON.parse(fs.readFileSync("src/data/listing.schema.json", "utf8"));
  const types = schema.properties.type.enum;
  for (const legacy of ["new-house", "resale-house", "apartment", "land", "project"]) assert.ok(types.includes(legacy));
  for (const added of ["apartment-secondary", "apartment-newbuild", "house-new", "house-secondary", "house-builder", "commercial", "garage", "parking-space"]) assert.ok(types.includes(added));
  const listings = JSON.parse(fs.readFileSync("src/data/listings.json", "utf8"));
  assertPublishedInventory();
  assert.equal(new Set(listings.map((item) => item.id)).size, listings.length);
  assertMediaIntegrity();
  assert.ok(listings.every((item) => item.verified === true));
  assert.equal(listings[0].price, 5670000);
  assert.equal(listings[0].location, "kamenolomni");
  assert.ok(fs.existsSync(path.join(root, listings[0].image.src)));
  for (const item of listings) {
    for (const image of [item.image, ...(item.gallery || [])]) assert.ok(fs.existsSync(path.join(root, image.src)), image.src);
  }
  const mediaManifest = JSON.parse(fs.readFileSync("src/data/listing-media-manifest.json", "utf8"));
  assert.equal(mediaManifest.filter((item) => item.status === "pending").length, 0);
  for (const item of mediaManifest.filter((entry) => entry.status === "done")) {
    assert.equal(item.files[0], "hero.webp");
    assert.equal(new Set(item.files).size, item.files.length);
    for (const file of item.files) assert.ok(fs.existsSync(path.join(root, "assets/images/listings", item.id, file)));
  }
  const newListings = listings.slice(26, 34);
  assert.deepEqual(newListings.map((item) => item.id), [
    "shk-h07-two-houses-kamenolomni",
    "shk-h08-two-houses-center",
    "shk-a14-renovated-2k-43",
    "shk-h09-renovated-76",
    "shk-l07-corner-12-sot",
    "shk-l08-goroda-budushchego-plot",
    "shk-l09-serviced-8-sot",
    "shk-l10-flat-6-sot"
  ]);
  assert.deepEqual(newListings.map((item) => item.price), [5100000, 5500000, 5650000, 3200000, 1500000, 2130000, 1400000, 900000]);
  assert.deepEqual(newListings.map((item) => 1 + item.gallery.length), [6, 7, 7, 10, 1, 4, 1, 1]);
  assert.match(read("listings/shk-h08-two-houses-center.html"), /Два дома рядом с центром Шахт/u);
  assert.match(read("listings/shk-a14-renovated-2k-43.html"), /2-комнатная квартира 43 м²/u);
  assert.match(read("listings/shk-l08-goroda-budushchego-plot.html"), /районе Города Будущего/u);
  assert.deepEqual(JSON.parse(fs.readFileSync("src/data/projects.json", "utf8")), []);
});

test("production rendering keeps the Pages base and adds canonical entity metadata", () => {
  const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
  const productionSite = {
    ...config,
    productionOrigin: config.productionOrigin,
    web3formsAccessKey: "test-only-placeholder"
  };
  const data = {
    locations: readJson("src/data/locations.json"),
    guides: readJson("src/data/guides.json"),
    pages: readJson("src/data/pages.json"),
    listings: readJson("src/data/listings.json"),
    projects: readJson("src/data/projects.json"),
    builders: readJson("src/data/builders.json"),
    team: readJson("src/data/team.json"),
    showcase: readJson("src/data/showcase.json")
  };
  const html = renderHome(createContext(productionSite, data), data.guides);
  assert.match(html, /name="robots" content="index,follow"/u);
  assert.ok(html.includes(`rel="canonical" href="${config.productionOrigin}/"`));
  assert.ok(html.includes(`property="og:image" content="${config.productionOrigin}/assets/images/og.png"`));
  assert.ok(html.includes(`"@id":"${config.productionOrigin}/#organization"`));
  assert.doesNotMatch(html, /сайт закрыт от индексации/u);
});

test("team publishes Yana Efimchenko and the team life gallery", () => {
  const team = read("team/index.html");
  const yanaPosition = team.indexOf('data-team-member="yana-efimchenko"');
  assert.ok(yanaPosition > team.indexOf('data-team-member="olga-chernenko"'));
  assert.match(team, /Ефимченко Яна Владимировна/u);
  assert.match(team, /tel:\+79882553101/u);
  assert.match(team, /tel:\+79185453854/u);
  const yana = read("team/yana-efimchenko.html");
  assert.match(yana, /yana-efimchenko-(?:360|640|960)\.webp/u);
  const yanaLead = yana.match(/<section class="lead-section"[\s\S]*?<\/section>/u)?.[0] || "";
  assert.match(yanaLead, /tel:\+79882553101/u);
  assert.match(yanaLead, /mailto:2382740@gmail\.com/u);
  assert.doesNotMatch(yana, /полную гарантию безопасности/u);
  for (const width of [360, 640, 960]) assert.ok(fs.existsSync(path.join(root, `assets/images/yana-efimchenko-${width}.webp`)));
  const life = JSON.parse(fs.readFileSync(path.resolve("src/data/team-life.json"), "utf8"));
  const gallery = team.match(/<section class="section team-life"[\s\S]*?<\/section>/u)?.[0] || "";
  assert.equal((gallery.match(/class="team-life__item"/gu) || []).length, life.items.length);
  for (const item of life.items) for (const width of item.widths) assert.ok(fs.existsSync(path.join(root, `assets/images/team-life/${item.key}-${width}.webp`)));
  const home = read("index.html");
  const teaser = home.match(/<section class="section team-life team-life--teaser"[\s\S]*?<\/section>/u)?.[0] || "";
  assert.equal((teaser.match(/class="team-life__item"/gu) || []).length, 3);
  assert.match(teaser, /team\/(?:index\.html)?#team-life/u);
});
