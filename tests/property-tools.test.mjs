import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import sharp from "sharp";
import { collectionUrl, readCollection, collectionLimit, collectionBuilderPath, propertyToolPaths } from "../assets/js/property-tool-model.js";

const page = "https://example.test/collection.html";
const collection = { agentId: "inessa-kovaleva", ids: ["shk-a02-budget-1k", "shk-l01-snt-plot"], title: "Квартиры & участки 🏡 #1", greeting: "Здравствуйте!\nЦена: 10% & «сравнить» <текст>." };
const read = file => fs.readFileSync(file, "utf8");

test("collection links round-trip only the version, IDs, title and greeting", () => {
  const url = new URL(collectionUrl(page, { ...collection, extra: "свойство вне формата" }));
  assert.equal(url.search, "");
  assert.match(url.hash, /^#s=[\w-]+$/u);
  const bytes = Buffer.from(url.hash.slice(3), "base64url");
  assert.deepEqual(JSON.parse(bytes.toString("utf8")), [1, collection.agentId, collection.ids, collection.title, collection.greeting]);
  assert.deepEqual(readCollection(url.hash), collection);
});

test("collection links reject unsupported, corrupted and oversized input", () => {
  const pack = data => "#s=" + Buffer.from(JSON.stringify(data)).toString("base64url");
  const valid = [1, collection.agentId, collection.ids, collection.title, collection.greeting];
  const hashes = [
    "", "#s=!", "#s=abcde", "#s=____", "#s=" + "a".repeat(2000),
    pack([2, ...valid.slice(1)]), pack([...valid, "extra"]),
    pack([1, "../../team", ...valid.slice(2)]),
    pack([1, valid[1], ["duplicate", "duplicate"], valid[3], valid[4]]),
    pack([1, valid[1], Array.from({ length: 13 }, (_, index) => `id-${index}`), valid[3], valid[4]]),
    pack([1, valid[1], valid[2], "   ", valid[4]])
  ];
  for (const hash of hashes) assert.equal(readCollection(hash), null, hash.slice(0, 60));
  assert.throws(() => collectionUrl(page, { ...collection, ids: [] }), TypeError);
  const longIds = Array.from({ length: collectionLimit }, (_, index) => `shk-${index}-`.padEnd(80, "a"));
  assert.throws(() => collectionUrl(page, { ...collection, ids: longIds, title: "Я".repeat(80), greeting: "Я".repeat(240) }), RangeError);
});

test("only the builder is excluded from indexing and the tools remain outside analytics", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read("dist/assets/js/site-config.js"), sandbox);
  const { analyticsPaths } = sandbox.window.DOMIAN_SITE_CONFIG;
  const sitemap = read("dist/sitemap.xml");
  for (const route of propertyToolPaths) {
    const html = read(`dist/${route}`);
    const indexable = route !== collectionBuilderPath;
    assert.ok(html.includes(`name="robots" content="${indexable ? "index" : "noindex"},follow"`), route);
    assert.equal(sitemap.includes(`/${route}</loc>`), indexable, route);
    assert.ok(!analyticsPaths.some(entry => entry.endsWith(`/${route}`)), route);
    assert.doesNotMatch(html, /attribution\.js|form-handler\.js/u, route);
  }
  const listing = read("dist/listings/shk-a02-budget-1k.html");
  assert.match(listing, /assets\/js\/form-handler\.js/u);
  assert.match(listing, /name="robots" content="index,follow"/u);
});

test("only verified individual profiles link to the collection builder", () => {
  const people = JSON.parse(read("src/data/team.json")).filter(person => person.verified === true);
  const links = new Map(people.map(person => [`team/${person.slug || person.id}.html`, person.id]));
  for (const file of fs.readdirSync("dist", { recursive: true }).filter(file => file.endsWith(".html"))) {
    const relative = file.replaceAll(path.sep, "/");
    const html = read(`dist/${file}`);
    const match = [...html.matchAll(/<a\b[^>]*href="[^"]*\/collection-builder\.html(?:#([^"]*))?"/gu)];
    const agent = links.get(relative);
    assert.equal(match.length, agent ? 1 : 0, relative);
    if (agent) {
      assert.equal(match[0][1], `agent=${agent}`);
      assert.match(html, /data-profile-tools[\s\S]*?aria-label="Инструменты агента"[\s\S]*?Создать подборку объектов/u);
    }
  }
});

test("collection serves static Open Graph metadata with the shared JPEG cover", async () => {
  const { productionOrigin } = JSON.parse(read("site.config.json"));
  const html = read("dist/collection.html");
  const tags = new Map([...html.matchAll(/<meta property="(og:[^"]+)" content="([^"]+)">/gu)].map(match => match.slice(1)));
  assert.equal(tags.get("og:title"), "Подборка недвижимости | Домиан Шахты");
  assert.equal(tags.get("og:url"), `${productionOrigin}/collection.html`);
  assert.equal(tags.get("og:image"), `${productionOrigin}/assets/images/collection-preview.jpg`);
  assert.match(tags.get("og:description"), /фотографии, цены и характеристики/u);
  const image = await sharp("dist/assets/images/collection-preview.jpg").metadata();
  assert.equal(image.format, "jpeg");
  assert.equal(image.width, Number(tags.get("og:image:width")));
  assert.equal(image.height, Number(tags.get("og:image:height")));
  assert.deepEqual([image.width, image.height], [1200, 630]);
});

test("catalogue derives comparison facts from published data", () => {
  const inventory = JSON.parse(read("dist/assets/data/listings.json"));
  assert.ok(inventory.every(item => item.verified === true));
  assert.deepEqual(inventory.find(item => item.id === "shk-a02-budget-1k").propertyFacts, {
    category: "apartments", district: "Машиносчётная", floor: 2, floors: 5, condition: "Жилое состояние"
  });
  const land = inventory.find(item => item.id === "shk-l01-snt-plot");
  assert.equal(land.propertyFacts.floor, null);
  assert.equal(land.propertyFacts.condition, null);
});

test("sources and production output contain no public WhatsApp or Meta integration", () => {
  const forbidden = /\bwhatsapp\b|\b(?:wa\.me|fb\.me|ig\.me|facebook\.com|facebook\.net|fbcdn\.net|instagram\.com|cdninstagram\.com|meta\.com)\b|\bfbq\s*\(|\b(?:facebook|meta)\s+(?:pixel|sdk|conversions? api)\b/iu;
  for (const root of ["src", "assets", "dist"]) {
    for (const file of fs.readdirSync(root, { recursive: true })) {
      if (!/\.(?:html?|m?js|css|json|xml|svg|txt|webmanifest)$/iu.test(file)) continue;
      const filename = path.join(root, file);
      assert.doesNotMatch(read(filename), forbidden, filename);
    }
  }
  const listing = read("dist/listings/shk-a02-budget-1k.html");
  assert.match(listing, /https:\/\/max\.ru\/:share\?text=/u);
  assert.match(listing, /https:\/\/t\.me\/share\/url\?url=/u);
  assert.match(listing, /data-copy-listing=/u);
});
