import { propertyToolPages } from "../src/property-tools.mjs";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { validateLegacyRedirects } from "../src/legacy-redirects.mjs";
import { EVENING_HOME_PATH } from "../src/evening-home.mjs";
import { reviewNewbuilds, publishedNewbuilds, isPublishedNewbuild, developerPath } from '../src/newbuilds.mjs';

const root = path.resolve(process.cwd(), "dist");
const config = JSON.parse(fs.readFileSync(path.resolve("site.config.json"), "utf8"));
const base = new URL(config.productionOrigin).pathname.replace(/\/$/u, "");
const htmlFiles = [];
const toolsByPath = new Map(propertyToolPages.map(page => [page.path, page]));
const newbuilds = JSON.parse(fs.readFileSync('src/data/newbuilds.json', 'utf8'));
const developers = JSON.parse(fs.readFileSync('src/data/developers.json', 'utf8'));
const reviewPages = [...reviewNewbuilds(newbuilds).map(item => `newbuilds/${item.slug}.html`), ...developers.items.filter(d => d.verified && !publishedNewbuilds(newbuilds).some(i => i.developerId === d.id)).map(developerPath)];
const technicalPages = ["404.html", "thanks.html", EVENING_HOME_PATH, ...reviewPages, ...propertyToolPages.filter(page => page.noindex).map(page => page.path)];
const verificationFiles = new Set([config.googleVerification?.file, config.yandexVerification?.file].filter(Boolean));

function visit(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) visit(target);
    else if (entry.name.endsWith(".html") && !verificationFiles.has(path.relative(root, target).replaceAll("\\", "/"))) htmlFiles.push(target);
  }
}

function matches(html, expression) {
  return Array.from(html.matchAll(expression));
}

function text(value) {
  return value.replace(/<[^>]*>/gu, " ").replace(/\s+/gu, " ").trim();
}

function resolveInternal(href, file) {
  const withoutHash = href.split("#")[0].split("?")[0];
  if (!withoutHash || /^(?:mailto:|tel:|https?:)/iu.test(withoutHash)) return null;
  let relative = withoutHash;
  const rootRelative = relative.startsWith("/");
  if (base && relative === `${base}/`) relative = "/";
  else if (base && relative.startsWith(`${base}/`)) relative = relative.slice(base.length);
  if (relative.startsWith("/")) relative = relative.slice(1);
  const resolved = relative
    ? path.resolve(root, relative.endsWith("/") ? path.join(relative, "index.html") : relative)
    : (rootRelative ? path.resolve(root, "index.html") : path.resolve(path.dirname(file), "index.html"));
  return resolved;
}

function resolveAsset(src) {
  const withoutHash = src.split("#")[0].split("?")[0];
  if (!withoutHash || /^(?:data:|https?:)/iu.test(withoutHash)) return null;
  let relative = withoutHash;
  if (base && relative.startsWith(`${base}/`)) relative = relative.slice(base.length);
  relative = relative.replace(/^\/+/, "");
  return path.resolve(root, relative);
}

if (!fs.existsSync(root)) throw new Error("dist is missing; run npm run build first");
visit(root);
const failures = [];
const legacyManifest = JSON.parse(fs.readFileSync("src/data/legacy-construction-urls.json", "utf8"));
const constructionData = JSON.parse(fs.readFileSync("src/data/construction-projects.json", "utf8"));
const legacyPaths = new Set(legacyManifest.entries.map(entry => entry.from));
const canonicalFiles = htmlFiles.map(file => path.relative(root, file).replaceAll("\\", "/")).filter(file => !legacyPaths.has(file));
const legacyByPath = validateLegacyRedirects(legacyManifest.entries, canonicalFiles, [...constructionData.items, ...(constructionData.builtExamples || [])]);
for (const from of legacyByPath.keys()) {
  if (!fs.existsSync(path.join(root, from))) failures.push(`${from}: legacy redirect was not generated`);
}
const inventory = JSON.parse(fs.readFileSync('src/data/listings.json','utf8'));
const inventoryByPath = new Map(inventory.map(item => ['listings/'+item.id+'.html', item]));
const builtExamples = JSON.parse(fs.readFileSync('src/data/construction-projects.json','utf8')).builtExamples || [];
const builtPaths = new Set(builtExamples.map(item => 'construction/projects/'+item.slug+'.html'));
const titles = new Map();
const descriptions = new Map();

for (const file of htmlFiles) {
  const relative = path.relative(root, file).replaceAll("\\", "/");
  const html = fs.readFileSync(file, "utf8");
  if (relative.startsWith('s/')) {
    const canonical = html.match(/rel="canonical" href="([^"]+)"/u)?.[1];
    if (!canonical || !inventory.some(item => canonical === `${config.productionOrigin}/listings/${item.id}.html`)) failures.push(`${relative}: short link has an invalid target`);
    if (!html.includes('name="robots" content="noindex,follow"') || !html.includes('data-promo-destination')) failures.push(`${relative}: short link metadata or fallback missing`);
    continue;
  }
  const redirect = legacyByPath.get(relative);
  if (redirect) {
    const target = `${config.productionOrigin}/${redirect.to}`;
    const destination = `${new URL(config.productionOrigin).pathname.replace(/\/$/u, "")}/${redirect.to}`;
    const canonicals = matches(html, /<link\s+rel="canonical"\s+href="([^"]+)"/giu);
    const refreshes = matches(html, /<meta\s+http-equiv="refresh"\s+content="([^"]+)"/giu);
    if (canonicals.length !== 1 || canonicals[0][1] !== target) failures.push(`${relative}: legacy canonical does not match its target`);
    if (refreshes.length !== 1 || refreshes[0][1] !== `0; url=${destination}`) failures.push(`${relative}: expected an immediate legacy redirect`);
    if (!html.includes(`<a href="${destination}">`)) failures.push(`${relative}: legacy fallback link missing`);
    if (!html.includes('name="robots" content="index,follow"') || /noindex|<script\b/iu.test(html)) failures.push(`${relative}: legacy redirect must work without JavaScript or noindex`);
    if ((html.match(/<h1\b/giu) || []).length !== 1) failures.push(`${relative}: legacy page must have one heading`);
    continue;
  }
  const h1 = matches(html, /<h1\b[^>]*>([\s\S]*?)<\/h1>/giu);
  const title = html.match(/<title>([\s\S]*?)<\/title>/iu)?.[1]?.trim();
  const description = html.match(/<meta\s+name="description"\s+content="([^"]+)"/iu)?.[1]?.trim();
  const robots = html.match(/<meta\s+name="robots"\s+content="([^"]+)"/iu)?.[1] || "";
  const canonicals = matches(html, /<link\s+rel="canonical"\s+href="([^"]+)"/giu);
  const jsonLd = matches(html, /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/giu);

  if (h1.length !== 1) failures.push(`${relative}: expected exactly one H1, got ${h1.length}`);
  if (!title || text(title).length < 20 || text(title).length > 90) failures.push(`${relative}: title length is outside 20–90`);
  if (!description || text(description).length < 70 || text(description).length > 220) failures.push(`${relative}: description length is outside 70–220`);
  if (!jsonLd.length) failures.push(`${relative}: JSON-LD is missing`);
  const record = inventoryByPath.get(relative);
  for (const block of jsonLd) {
    try {
      JSON.parse(block[1], (key, node) => {
        if (record && node?.["@type"] === "Offer") {
          const shown = html.match(/class="listing-detail__price">([^<]+)</u)?.[1];
          const agrees = Number.isFinite(record.price)
            ? node.priceCurrency === "RUB" && node.price === record.price && shown?.replace(/\s/gu, "") === record.price + "₽"
            : !("price" in node || "priceCurrency" in node) && shown === "Цена по запросу";
          if (!agrees)
            failures.push(relative + ": visible price, source and Offer must agree");
        }
        return node;
      });
    } catch { failures.push(`${relative}: invalid JSON-LD`); }
  }

  if (record && (!record.verifiedAt || !record.verifiedBy) && /"@type":"Offer"/u.test(html)) failures.push(relative + ': unconfirmed Offer');
  if (builtPaths.has(relative) && /"@type":"(?:Product|Offer)"/u.test(html)) failures.push(relative + ': portfolio example treated as an offer');
  if (/"@type":"(?:AggregateRating|Review)"|"aggregateRating"/u.test(html)) failures.push(relative + ': third-party review schema');
  const technical = technicalPages.includes(relative) || relative.startsWith("promo/");
  const route = relative === "index.html" ? "/" : relative.endsWith("/index.html") ? `/${relative.slice(0, -"index.html".length)}` : `/${relative}`;
  const canonical = `${config.productionOrigin}${route}`;
  if (robots.toLowerCase() !== (technical ? "noindex,follow" : "index,follow")) failures.push(`${relative}: incorrect robots directive`);
  if (canonicals.length !== 1 || canonicals[0][1] !== canonical) failures.push(`${relative}: incorrect canonical`);
  if (!html.includes(`<meta property="og:url" content="${canonical}">`)) failures.push(`${relative}: incorrect og:url`);
  const listingItem = inventoryByPath.get(relative);
  const promoMeta = listingItem ? fs.readdirSync(path.join(root, 'assets/promo', listingItem.id)).find(version => fs.existsSync(path.join(root, 'assets/promo', listingItem.id, version, 'manifest.json'))) : null;
  const project = newbuilds.items.find(item => isPublishedNewbuild(item) && relative === `newbuilds/${item.slug}.html`);
  const ogImage = listingItem ? `assets/promo/${listingItem.id}/${promoMeta}/post.png` : relative === EVENING_HOME_PATH ? "assets/images/editorial/house-dark-cta-1440.webp" : (project?.cover?.src || toolsByPath.get(relative)?.ogImage || "assets/images/og.png");
  if (!html.includes(`<meta property="og:image" content="${config.productionOrigin}/${ogImage}">`)) failures.push(`${relative}: incorrect og:image`);
  if (/prelaunch|demo|data:,/iu.test(html)) failures.push(`${relative}: launch placeholder in HTML`);
  if (!html.includes(`${base}/favicon.ico`) || !html.includes(`${base}/manifest.webmanifest`)) failures.push(`${relative}: site icons missing`);

  if (title) {
    if (titles.has(title)) failures.push(`${relative}: duplicate title also used by ${titles.get(title)}`);
    else titles.set(title, relative);
  }
  if (description) {
    if (descriptions.has(description)) failures.push(`${relative}: duplicate description also used by ${descriptions.get(description)}`);
    else descriptions.set(description, relative);
  }

  for (const link of matches(html, /<a\b[^>]*\shref="([^"]+)"/giu)) {
    const href = link[1];
    if (/index\.html(?:[#?]|$)/iu.test(href)) failures.push(`${relative}: internal link exposes index.html: ${href}`);
    const target = resolveInternal(href, file);
    if (target && !fs.existsSync(target)) failures.push(`${relative}: broken internal link ${href}`);
  }


  for (const image of matches(html, /<img\b([^>]*)\ssrc="([^"]+)"([^>]*)>/giu)) {
    const attributes = `${image[1]} ${image[3]}`;
    const target = resolveAsset(image[2]);
    if (target && !fs.existsSync(target)) failures.push(`${relative}: missing image ${image[2]}`);
    if (!/\bwidth="\d+"/iu.test(attributes) || !/\bheight="\d+"/iu.test(attributes)) failures.push(`${relative}: image lacks width/height ${image[2]}`);
    if (!/\balt="[^"]+"/iu.test(attributes)) failures.push(`${relative}: image lacks meaningful alt ${image[2]}`);
  }

  for (const source of matches(html, /<source\b[^>]*\ssrcset="([^"]+)"/giu)) {
    for (const candidate of source[1].split(",")) {
      const src = candidate.trim().split(/\s+/u)[0];
      const target = resolveAsset(src);
      if (target && !fs.existsSync(target)) failures.push(`${relative}: missing responsive image ${src}`);
    }
  }
}

const robotsText = fs.readFileSync(path.join(root, "robots.txt"), "utf8");
if (/Disallow:\s*\//iu.test(robotsText) || !robotsText.includes(`Sitemap: ${config.productionOrigin}/sitemap.xml`)) failures.push("robots.txt: invalid production directives");
for (const file of [".nojekyll", "sitemap.xml", "favicon.ico", "manifest.webmanifest", "assets/icons/favicon.svg", "assets/icons/apple-touch-icon.png", "assets/images/og.png", "assets/js/site-config.js", "assets/js/site.js", "assets/js/form-handler.js", "404.html"]) {
  if (!fs.existsSync(path.join(root, file))) failures.push(`missing production file: ${file}`);
}
const sitemap = fs.existsSync(path.join(root, "sitemap.xml")) ? fs.readFileSync(path.join(root, "sitemap.xml"), "utf8") : "";
const actualUrls = matches(sitemap, /<loc>([^<]+)<\/loc>/giu).map((match) => match[1]);
const expectedUrls = htmlFiles.map((file) => path.relative(root, file).replaceAll("\\", "/"))
  .filter((relative) => !technicalPages.includes(relative) && !legacyPaths.has(relative) && !relative.startsWith("promo/") && !relative.startsWith("s/"))
  .map((relative) => `${config.productionOrigin}${relative === "index.html" ? "/" : relative.endsWith("/index.html") ? `/${relative.slice(0, -"index.html".length)}` : `/${relative}`}`);
if (actualUrls.length !== expectedUrls.length || new Set(actualUrls).size !== expectedUrls.length || expectedUrls.some((url) => !actualUrls.includes(url))) failures.push("sitemap.xml: routes do not match indexable pages");
for (const provider of ["google", "yandex"]) {
  const verification = config[`${provider}Verification`];
  if (verification?.file && (!fs.existsSync(path.join(root, verification.file)) || fs.readFileSync(path.join(root, verification.file), "utf8") !== verification.content)) failures.push(`${provider} verification file missing or changed`);
}

if (failures.length) {
  console.error(`SEO audit failed (${failures.length}):\n- ${failures.join("\n- ")}`);
  process.exit(1);
}

console.log(`SEO audit passed: ${htmlFiles.length - legacyByPath.size} canonical/technical pages and ${legacyByPath.size} legacy redirects; valid metadata, links/media and production indexation rules.`);
