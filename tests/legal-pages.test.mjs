import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const config = JSON.parse(fs.readFileSync("site.config.json", "utf8"));
const documents = new Map([
  ["privacy.html", 12],
  ["personal-data-consent.html", 7],
  ["cookies.html", 5],
  ["offer.html", 8],
  ["details.html", 8]
]);
const sitemap = fs.readFileSync("dist/sitemap.xml", "utf8");
const forbidden = /Алиев|Зухр|Рахитов|Квартал|domian-161\.ru|Аксай|Толпинск|662104294378|325619600005191|15 января 2025|инспекция Федеральной налоговой службы|79536091122|953 609-11-22|zuhra_2010|109303205|Webvisor|clickmap|trackLinks|79188504488/iu;

for (const [file, sectionCount] of documents) {
  test(`legal document ${file} has the correct identity, sections, links and sitemap entry`, () => {
    const html = fs.readFileSync(`dist/${file}`, "utf8");
    const body = html.match(/<article class="legal-content container">([\s\S]+?)<\/article>/u)?.[1];
    assert.ok(body);
    for (const value of [config.legal.inn, config.legal.ogrnip, config.phoneHref, config.email, `${config.productionOrigin}/`, "Воронин"]) {
      assert.ok(body.includes(value), `${file}: ${value}`);
    }
    assert.match(body, /г\. Шахты, ул\. Маяковского, 18А/u);
    assert.doesNotMatch(html, forbidden);
    assert.doesNotMatch(body, /\{\{\w+\}\}/u);
    assert.equal([...body.matchAll(/<section>/gu)].length, sectionCount);
    assert.equal([...body.matchAll(/<h2>/gu)].length, sectionCount);
    const url = `${config.productionOrigin}/${file}`;
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
    assert.ok(sitemap.includes(`<loc>${url}</loc>`));
    const footer = html.match(/<footer class="site-footer">([\s\S]+?)<\/footer>/u)?.[1];
    assert.ok(footer);
    for (const target of documents.keys()) {
      assert.ok(body.includes(`href="/${target}"`), `${file}: document link ${target}`);
      assert.ok(footer.includes(`href="/${target}"`), `${file}: footer link ${target}`);
    }

    if (file === "details.html") {
      for (const value of Object.values(config.bank)) assert.ok(body.includes(value), value);
    }
    if (["privacy.html", "personal-data-consent.html", "cookies.html"].includes(file)) {
      for (const id of [config.metrikaId, config.ga4Id]) assert.ok(body.includes(String(id)), String(id));
      assert.match(body, /только после отдельного согласия посетителя/u);
    }
    if (file === "offer.html") assert.match(body, /<strong>не является публичной офертой<\/strong>/u);
  });
}
