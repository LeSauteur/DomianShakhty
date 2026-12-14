import { activeNewbuilds, publishedNewbuilds } from '../src/newbuilds.mjs';
import { assertPublishedInventory } from './helpers/catalog-integrity.mjs';
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const repo = path.resolve(".");
const dist = path.join(repo, "dist");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(repo, file), "utf8"));
const readDist = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const newbuilds = readJson("src/data/newbuilds.json");
const construction = readJson("src/data/construction-projects.json");
const manifest = readJson("src/data/catalog-import-manifest.json");

function mediaFor(items, keys) {
  return items.flatMap((item) => keys.flatMap((key) => {
    const value = item[key];
    return Array.isArray(value) ? value : value ? [value] : [];
  }));
}

function countBy(items, selector) {
  return items.reduce((counts, item) => {
    const key = selector(item);
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
}

test("import manifest and catalog counts remain exact", () => {
  const baseline = readJson('docs/newbuilds/target-baseline.json');
  assert.equal(baseline.itemCount, manifest.newbuilds.importedCount);
  assert.equal(baseline.itemCount, 78);
  assert.equal(newbuilds.items.length, readJson('docs/newbuilds/audit-summary.json').records);
  for (const old of baseline.items) assert.equal(newbuilds.items.find(i=>i.slug===old.slug)?.id, old.id, old.slug);
  assert.equal(construction.items.length, manifest.construction.importedCount);
  assert.equal(manifest.newbuilds.sourceCount, manifest.newbuilds.importedCount);
  assert.ok(manifest.newbuilds.importedCount > 0);
  assert.equal(manifest.construction.sourceCount, manifest.construction.importedCount);
  assert.ok(manifest.construction.importedCount > 0);
  assert.equal(new Set(newbuilds.items.map((item) => item.slug)).size, newbuilds.items.length);
  assert.equal(new Set(construction.items.map((item) => item.slug)).size, construction.items.length);
});

test("newbuild truthfulness states and prices are preserved", () => {
  const completeness = countBy(newbuilds.items, (item) => item.completeness.state);
  assert.deepEqual(completeness, readJson('docs/newbuilds/audit-summary.json').completeness);
  assert.equal(newbuilds.items.filter((item) => item.price.verified === true).length, readJson('docs/newbuilds/audit-summary.json').verifiedPrices);
  assert.equal(newbuilds.items.filter((item) => item.price.verified === false).length, readJson('docs/newbuilds/audit-summary.json').unverifiedPrices);
  for (const item of newbuilds.items) {
    if (!item.price.verified) {
      assert.equal(item.price.type, "on_request", item.slug);
      assert.equal(item.price.value, null, item.slug);
    }
    assert.ok(item.city || item.completeness.state === "needs_review", `${item.slug}: missing geography must remain visible as incomplete`);
  }
});

test("construction projects remain separate from secondary inventory", () => {
  const statuses = countBy(construction.items, (item) => item.priceStatus);
  assert.deepEqual(statuses, { request: 3, "dated-confirmed": 4, "partner-outdated": 15, individual: 4 });
  assert.deepEqual(countBy(construction.items, (item) => item.builder), {
    "ДоманСтрой": 7,
    "Партнёрская подборка": 15,
    "Эквита": 4
  });
  const serialized = JSON.stringify({ newbuilds, construction });
  for (const forbidden of ["output/apartments", "output/houses/house_", "secondary-apartment", "secondary-house", "owner-listing"]) {
    assert.doesNotMatch(serialized, new RegExp(forbidden, "u"));
  }
  const existingListings = readJson("src/data/listings.json");
  assert.deepEqual(existingListings[0] && { id: existingListings[0].id, price: existingListings[0].price, verified: existingListings[0].verified }, { id: "dom-chistovaya-kamenolomni", price: 5670000, verified: true });
  assertPublishedInventory();
});

test("published concrete inventory count is exact and separate from catalogs", () => {
  const existingListings = readJson("src/data/listings.json");
  const available = existingListings.filter((item) => item.verified === true && item.status === "available");
  assertPublishedInventory();
  for (const item of available) {
    assert.ok(!newbuilds.items.some(x=>x.id===item.id));
    assert.ok(!construction.items.some(x=>x.id===item.id));
    assert.ok(fs.existsSync(path.join(dist,'listings',item.id+'.html')));
  }
  const baseline = readJson('docs/newbuilds/target-baseline.json');
  assert.equal(baseline.itemCount, manifest.newbuilds.importedCount);
  assert.equal(baseline.itemCount, 78);
  assert.equal(newbuilds.items.length, readJson('docs/newbuilds/audit-summary.json').records);
  for (const old of baseline.items) assert.equal(newbuilds.items.find(i=>i.slug===old.slug)?.id, old.id, old.slug);
  assert.equal(construction.items.length, manifest.construction.importedCount);
});

test("construction cards use unique customer-facing house titles", () => {
  const titles = construction.items.map((item) => item.title);
  assert.equal(new Set(titles).size, construction.items.length);
  assert.ok(titles.every((title) => /дом под ключ/iu.test(title)));
  assert.doesNotMatch(titles.join("\n"), /Проект DS|Эквита №|ТИП-О/iu);
});

test("construction project URLs are neutral and customer-facing", () => {
  const slugs = construction.items.map((item) => item.slug);
  assert.ok(slugs.every((slug) => /dom/u.test(slug)), slugs.join("\n"));
  assert.doesNotMatch(slugs.join("\n"), /domanstroy|eqvita|partner-house|\bds-|\beq-/iu);
  const catalog = readDist("construction.html");
  assert.doesNotMatch(catalog, /domanstroy|eqvita|partner-house|construction\/projects\/(?:ds-|eq-)/iu);
  for (const item of construction.items) {
    const html = readDist(`construction/projects/${item.slug}.html`);
    assert.match(html, new RegExp(`data-construction-project="${item.slug}"`, "u"), item.slug);
    assert.doesNotMatch(html, /domanstroy|eqvita|partner-house/iu, item.slug);
  }
});

test("public catalog pages omit internal source and presentation notes", () => {
  const pages = [
    ...newbuilds.items.filter(i=>i.verified || i.legacyPublished).map((item) => readDist(`newbuilds/${item.slug}.html`)),
    ...construction.items.map((item) => readDist(`construction/projects/${item.slug}.html`))
  ].join("\n");
  assert.doesNotMatch(pages, /Обезличенная партнёрская презентация|Партнёрская презентация|Происхождение данных|Материалы проекта, не оферта|Источник и актуальность|Официальный источник|Документ:\s|по данным источника|первичном источнике|по расчёту презентации|Ориентир из презентации/iu);
});

test("construction pages do not expose builders, internal codes or source labels", () => {
  const files = ["index.html", "construction.html", ...construction.items.map((item) => `construction/projects/${item.slug}.html`)];
  const forbidden = /ДоманСтрой|Эквита|Партнёрская подборка|\bDS-\d|\bEQ-\d|\bВариант\s+\d|источник(?:и|а|е|ом)?\s+проект/iu;
  for (const file of files) {
    const html = readDist(file);
    const visibleText = html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu, " ")
      .replace(/<[^>]+>/gu, " ");
    const imageAlts = [...html.matchAll(/\salt="([^"]*)"/gu)].map((match) => match[1]).join(" ");
    const description = html.match(/<meta name="description" content="([^"]*)"/u)?.[1] || "";
    assert.doesNotMatch([visibleText, imageAlts, description].join("\n"), forbidden, file);
  }
});

test("partner house cards are anonymized and use the supplied presentation values", () => {
  const partnerItems = construction.items.filter((item) => item.builderId === "partner-selection");
  assert.equal(partnerItems.length, 15);
  assert.deepEqual(partnerItems.map((item) => [item.area, item.price, item.monthlyPayment]), [
    [69.9, 4545947, 21804], [75, 4797000, 23008], [83.8, 5449933, 26140], [84, 5345225, 25637], [85, 5345225, 25637],
    [90, 5659650, 27145], [99, 6172353, 29605], [105, 6433560, 30857], [107, 6613670, 31721], [109, 6737290, 32314],
    [111.1, 7320935, 35114], [114.2, 8667209, 41571], [124, 7597728, 36441], [137, 8688814, 41675], [142.2, 10012444, 48023]
  ]);
  const publicProjectData = JSON.stringify(partnerItems);
  assert.doesNotMatch(publicProjectData, /Союз Застройщиков|soyuz-|souz-zastroi|Ростов \(1\)/iu);
  const builtExamples = partnerItems.filter((item) => item.imageKind === "Пример построенного дома");
  assert.deepEqual(builtExamples.map((item) => [item.area, item.gallery.length]), [[75, 6], [83.8, 4], [105, 9], [111.1, 8]]);
  assert.ok(builtExamples.every((item) => item.mainImage.src.includes("/built-example-")));
  assert.equal(builtExamples.flatMap((item) => [item.mainImage, ...item.gallery]).length, 31);
  assert.ok(partnerItems.filter((item) => !builtExamples.includes(item)).every((item) => item.gallery.length === 0 && item.mainImage.src.includes("/plan-")));
  const catalog = readDist("construction.html");
  assert.match(catalog, /от 4\s545\s947 ₽/u);
  assert.doesNotMatch(catalog, /product-card__payment|₽\/мес\./u);
  assert.doesNotMatch(catalog, /Союз Застройщиков|soyuz-|souz-zastroi/iu);
  const builtPage = readDist("construction/projects/dom-pod-klyuch-83-8m2-s-terrasoy.html");
  assert.match(builtPage, /Примеры близкого архитектурного профиля/u);
  assert.match(builtPage, /Точное соответствие выбранной планировке, фасаду и комплектации подтверждается агентством/u);
});

test("all imported responsive media is local WebP and exists", () => {
  const media = [
    ...mediaFor(newbuilds.items, ["cover", "images", "floorplans"]),
    ...mediaFor(construction.items, ["mainImage", "gallery", "floorPlans"])
  ];
  assert.ok(media.length >= 208);
  for (const image of media) {
    assert.match(image.src, /^assets\/images\/(?:newbuilds|construction-projects)\/.+\.webp$/u);
    assert.ok(fs.existsSync(path.join(repo, image.src)), image.src);
    assert.ok(Number(image.width) > 0 && Number(image.height) > 0, image.src);
    for (const variant of image.srcset || []) {
      assert.match(variant.src, /\.webp$/u);
      assert.ok(fs.existsSync(path.join(repo, variant.src)), variant.src);
      assert.ok(Number(variant.width) > 0, variant.src);
    }
  }
  const generatedFiles = ["assets/images/newbuilds", "assets/images/construction-projects"]
    .flatMap((directory) => fs.readdirSync(path.join(repo, directory), { recursive: true }).filter((file) => file.endsWith(".webp")));
  assert.equal(generatedFiles.length, readJson('docs/newbuilds/audit-summary.json').responsiveWebpFiles);
  const references=[];
  const visit=value=>{if(typeof value==="string" && /^assets\/images\/(newbuilds|construction-projects)\/.+\.webp$/.test(value))references.push(value);else if(value&&typeof value==="object")Object.values(value).forEach(visit);};
  visit(newbuilds);visit(construction);
  const actual=["assets/images/newbuilds", "assets/images/construction-projects"].flatMap(d=>fs.readdirSync(d,{recursive:true}).filter(n=>n.endsWith(".webp")).map(n=>d+"/"+n.replaceAll("\\","/")));
  assert.deepEqual([...new Set(references)].sort(),actual.sort());
  assert.ok(generatedFiles.every((file) => !file.endsWith("-480.webp")));
});

test("catalog and detail pages are generated with production SEO", () => {
  assert.equal((readDist("newbuilds.html").match(/data-product-card/gu) || []).length, activeNewbuilds(newbuilds).length);
  assert.equal((readDist("construction.html").match(/data-product-card/gu) || []).length, construction.items.length);
  for (const item of publishedNewbuilds(newbuilds)) {
    const file = `newbuilds/${item.slug}.html`;
    assert.ok(fs.existsSync(path.join(dist, file)), file);
    const html = readDist(file);
    assert.match(html, /name="robots" content="index,follow"/u);
    assert.match(html, /rel="canonical" href="https:\/\/xn--80aakqtid1b0a2a0b\.xn--p1ai\/newbuilds\//u);
    assert.match(html, /"@type":"Service"/u);
    assert.doesNotMatch(html, /"@type":"(?:Product|Offer)"/u);
  }
  for (const item of construction.items) {
    const file = `construction/projects/${item.slug}.html`;
    assert.ok(fs.existsSync(path.join(dist, file)), file);
    const html = readDist(file);
    assert.match(html, /name="robots" content="index,follow"/u);
    assert.match(html, /rel="canonical" href="https:\/\/xn--80aakqtid1b0a2a0b\.xn--p1ai\/construction\/projects\//u);
    assert.match(html, /"@type":"Service"/u);
    assert.doesNotMatch(html, /"@type":"(?:Product|Offer)"/u);
  }
});

test("homepage features only complete newbuilds and never promotes archived construction prices", () => {
  const home = readDist("index.html");
  const newbuildSlugs = [...home.matchAll(/data-home-newbuild="([^"]+)"/gu)].map((match) => match[1]);
  const constructionSlugs = [...home.matchAll(/data-home-construction="([^"]+)"/gu)].map((match) => match[1]);
  assert.equal(newbuildSlugs.length, 0);
  assert.match(home, /Новостройки Шахт/u);
  assert.ok(home.indexOf('href="/zhk-aleksandrovskiy-park.html"', home.indexOf('data-home-section="newbuilds"')) < home.indexOf('Новостройки Ростова и области'));
  assert.equal(constructionSlugs.length, 6);
  for (const slug of newbuildSlugs) {
    const item = newbuilds.items.find((candidate) => candidate.slug === slug);
    assert.equal(item?.completeness.state, "complete", slug);
    assert.match(home, new RegExp(`href="/newbuilds/${slug}\\.html"`, "u"));
  }
  const constructionSection = home.match(/data-home-section="construction"[\s\S]*?<\/section>/u)?.[0] || "";
  assert.doesNotMatch(constructionSection, /Архивный ориентир|2023/u);
  for (const slug of constructionSlugs) {
    assert.match(home, new RegExp(`href="/construction/projects/${slug}\\.html"`, "u"));
    const item = construction.items.find((candidate) => candidate.slug === slug);
    if (item?.priceStatus !== "dated-confirmed") {
      const card = constructionSection.match(new RegExp(`data-home-construction="${slug}"[\\s\\S]*?<\\/article>`, "u"))?.[0] || "";
      assert.match(card, /Стоимость по расчёту/u, slug);
      if (Number.isFinite(item?.price)) assert.doesNotMatch(card, new RegExp(String(item.price), "u"), slug);
    }
  }
  assert.match(home, /Новостройки Ростова и области/u);
  assert.match(home, /Все 26 проектов/u);
});
