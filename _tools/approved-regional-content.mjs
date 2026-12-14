// Regional geography is intentional content, not a copied donor-office address.
// Only catalog data and its generated routes may contain these names.
import fs from 'node:fs';
const catalog = JSON.parse(fs.readFileSync('src/data/newbuilds.json', 'utf8'));
const developers = JSON.parse(fs.readFileSync('src/data/developers.json', 'utf8'));
const routes = new Set([
  'dist/newbuilds.html', 'dist/developers/index.html',
  ...catalog.items.filter(i => i.verified || i.legacyPublished).map(i => `dist/newbuilds/${i.slug}.html`),
  ...developers.items.filter(d => d.verified).map(d => `dist/developers/${d.slug}.html`),
  'src/data/newbuilds.json', 'src/data/developers.json',
]);
export function maskApprovedRegionalGeography(file, text) {
  return routes.has(file) ? text.replace(/новочеркасск(?:ое|ий|ого|ом|е|а|у)?|малиновского|malinovskogo/giu, '[regional geography]') : text;
}
