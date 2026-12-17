import { formConsent } from "./legal.mjs";
import { SCENARIOS, filterCatalog } from './catalog-pump.mjs';
export function catalogScenarios(items) {
  return SCENARIOS.map(s => ({ ...s, count: filterCatalog(items, { scenario: s.key }).length })).filter(s => s.count >= 3);
}
export function scenarioTiles(items) {
  const scenarios = catalogScenarios(items);
  return scenarios.length ? `<nav class="pump-quick catalog-scenarios" aria-label="Подборки по сценарию">${scenarios.map(s => `<a href="?scenario=${s.key}" data-scenario-link="${s.key}"><strong>${s.label}</strong><span>${s.count} объектов ↗</span></a>`).join('')}</nav>` : '';
}
