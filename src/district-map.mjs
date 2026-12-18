import config from "./data/district-map.json" with { type: "json" };
import geo from "./data/district-map-geo.json" with { type: "json" };
import { SEARCH_CATEGORIES } from "./listing-search.mjs";
import { geographicInventory, mapDistricts, matchingDistricts } from "./map-geography.mjs";
import evidence from "./data/map-geography.json" with { type: "json" };
import { activeNewbuilds } from "./newbuilds.mjs";
export { matchingDistricts };

const esc = (value = "") => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
export function mapPosition({ lon, lat }) {
  const { lon0, lat0, cosLat, k, viewBox: [x, y, width, height] } = config.projection;
  return `left:${(((lon - lon0) * cosLat * k - x) / width * 100).toFixed(2)}%;top:${(((lat0 - lat) * k - y) / height * 100).toFixed(2)}%`;
}

// Same two-pass Chaikin smoothing as the approved prototype, at build time.
function smooth(path, passes = 2) {
  return (path.match(/M[^M]*/gu) || []).map(part => {
    const nums = part.match(/-?\d+(?:\.\d+)?/gu).map(Number);
    let points = Array.from({ length: nums.length / 2 }, (_, i) => [nums[i * 2], nums[i * 2 + 1]]);
    const closed = part.trim().endsWith("Z");
    for (let pass = 0; pass < passes && points.length > 2; pass++) {
      const next = closed ? [] : [points[0]];
      for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        next.push([.75 * a[0] + .25 * b[0], .75 * a[1] + .25 * b[1]], [.25 * a[0] + .75 * b[0], .25 * a[1] + .75 * b[1]]);
      }
      if (!closed) next.push(points.at(-1));
      points = next;
    }
    // Round only the serialized geometry, within 0.5 viewBox units. This is
    // under a CSS pixel at target widths and avoids ~7KB of decimal markup.
    return `M${points.map(p => p.map(n => n.toFixed(0)).join(" ")).join("L")}${closed ? "Z" : ""}`;
  }).join("");
}

export function districtInventory(listings, districts = mapDistricts) {
  return geographicInventory(listings, districts).filter(d => d.kind === "point" || districts.some(p => p.key === d.key));
}
function countLabel(n) {
  const word = n % 10 === 1 && n % 100 !== 11 ? "объект" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "объекта" : "объектов";
  return `${n} ${word} в каталоге`;
}
const rub = value => new Intl.NumberFormat("ru-RU").format(value) + " ₽";
const description = stat => !stat.count ? "Сейчас здесь нет предложений. Оставьте запрос на подбор." :
  stat.min == null ? "Стоимость уточняйте в карточках." :
  stat.min === stat.max ? `Цена: ${rub(stat.min)}` : `Цены: ${rub(stat.min)} – ${rub(stat.max)}`;
const safeJson = value => JSON.stringify(value).replaceAll("<", "\\u003c");

export function localMapComplexes(ctx) {
  return (ctx.localComplexes || []).filter(item => item.publish === true && item.officeSells === true && item.confirmedAt && item.confirmedBy).map(item => {
    const area = evidence.newbuildAreas.find(e => e.slug === item.slug && e.address === item.address && e.source && Number.isFinite(e.lat) && Number.isFinite(e.lon));
    const page = ctx.pages?.find(p => p.slug === "zhk-" + item.slug);
    if (!page) return null;
    const image = page.sections?.find(s => s.kind === "official-media")?.image;
    const statuses = [...new Set((item.buildings || []).map(b => b.facts?.status?.value).filter(Boolean))];
    const price = item.facts?.price?.value;
    return {
      slug: item.slug, name: item.name, address: item.address, area: area ? { lat: area.lat, lon: area.lon, precision: area.precision } : null,
      description: statuses.length ? statuses.join(" · ") : "Запросите сроки и наличие квартир по корпусам.",
      price: item.facts?.price?.verified === true && Number.isFinite(price) && price > 0 ? rub(price) : "Цена по запросу",
      image: image ? { src: ctx.href(image.srcset?.find(s => s.width >= 650)?.src || image.src), alt: image.alt } : null,
      href: ctx.href("zhk-" + item.slug + ".html"), request: ctx.href("zhk-" + item.slug + ".html#lead-form-section")
    };
  }).filter(Boolean);
}
export function renderDistrictMap(ctx) {
  const groups = geographicInventory(ctx.listings);
  const total = groups.reduce((s,d) => s + d.count, 0);
  const totalByType = Object.fromEntries(Object.keys(SEARCH_CATEGORIES).map(k => [k, groups.reduce((sum,d) => sum + d.byType[k].count, 0)]));
  const types = Object.entries(SEARCH_CATEGORIES).filter(([k]) => k !== "parking" || totalByType[k]).map(([key,label]) => ({key,label:key === "all" ? "Все" : label,count:totalByType[key]}));
  const complexes = localMapComplexes(ctx);
  const regional = activeNewbuilds(ctx.newbuilds).length;
  const catalog = ctx.href("catalog.html");
  const url = key => catalog + "?district=" + encodeURIComponent(key);
  const names = { razdorskaya:"Раздорская", internatsionalny:"Интернациональный", melikhovskaya:"Мелиховская", "october-district":"Октябрьский район", novel:"Другие территории" };
  const data = Object.fromEntries(groups.map(d => [d.key, {
    name:d.name, kind:d.kind, count:d.count, byType:d.byType, countLabel:countLabel(d.count),
    kicker:d.kind === "point" ? "Район / ориентир" : "Предложения без точки",
    text:description(d.byType.all),
    links:[{label:d.kind === "point" ? "Все объекты в районе" : "Смотреть предложения",href:url(d.key)}],
    territories:Object.entries(d.territories).map(([key,stats]) => ({key, label:ctx.locations?.find(l=>l.slug===key)?.name || names[key] || key, stats, href:url(d.key)+"&city="+(key==="october-district"?"shakhty":encodeURIComponent(key))})),
    cta:d.count ? (d.kind === "point" ? "Подобрать в этом районе" : "Подобрать недвижимость") : "Оставить запрос"
  }]));
  const current = data.center;
  const onPoints = groups.filter(d => d.kind === "point").reduce((n,d) => n+d.count,0);
  const initialTypes = types.filter(t=>t.key!=="all" && current.byType[t.key].count).map(t=>`${t.label} ${current.byType[t.key].count}`).join(" · ");
  const pins = groups.filter(d => d.kind === "point").map(d => `<button type="button" class="district-map__pin district-map__pin--${esc(d.labelSide)}" style="${mapPosition(d)}" data-district="${esc(d.key)}" aria-pressed="${d.key === "center"}" aria-label="${esc(d.name)}, ${countLabel(d.count)}"><i aria-hidden="true" data-pin-count>${d.count}</i><span>${esc(d.name)}</span></button>`).join("");
  const complexPins = complexes.filter(c => c.area).map(c => `<button type="button" class="district-map__complex-pin" style="${mapPosition(c.area)}" data-map-complex="${esc(c.slug)}" title="${esc(c.name)} · ориентир" aria-label="ЖК ${esc(c.name)}, приблизительное расположение" aria-pressed="false"><i aria-hidden="true">▦</i></button>`).join("");
  const chips = groups.filter(d => d.kind === "point").map(d => `<a class="district-map__chip" href="${esc(url(d.key))}" data-district="${esc(d.key)}">${esc(d.name)} <b data-chip-count>${d.count}</b></a>`).join("");
  const extra = groups.filter(d => d.kind !== "point").map(d => `<a class="district-map__area" href="${esc(url(d.key))}" data-district="${esc(d.key)}">${esc(d.name)} <b data-chip-count>${d.count}</b></a>`).join("");
  const filterLinks = types.map(t => `<a class="district-map__filter" data-map-filter="${t.key}" href="${esc(catalog+(t.key==="all"?"":"?type="+t.key))}" aria-current="${t.key==="all"?"true":"false"}">${esc(t.label)}</a>`).join("");
  const complexLinks = complexes.map(c => `<a class="district-map__complex-link" data-map-complex="${esc(c.slug)}" href="${esc(c.href)}">▦ ${esc(c.name)}</a>`).join("");
  return `<div class="district-map" data-district-map>
    <div class="district-map__head"><div><strong>Найдите недвижимость на карте</strong><span data-map-total>${countLabel(total)}</span></div><a class="district-map__all" href="${esc(catalog)}" data-map-catalog>Весь каталог →</a></div>
    <nav class="district-map__filters" aria-label="Тип недвижимости">${filterLinks}<a class="district-map__filter district-map__filter--gold" data-map-filter="newbuilds" href="${ctx.href("novostroyki-shakhty.html")}" aria-current="false">Новостройки</a></nav>
    <p class="district-map__summary" data-map-summary aria-live="polite">На точках ${onPoints} · вне точек ${total-onPoints}</p>
    <div class="district-map__canvas" style="aspect-ratio:${config.projection.viewBox[2]}/${config.projection.viewBox[3]}">
      <svg class="district-map__geometry" viewBox="${config.projection.viewBox.join(" ")}" aria-hidden="true">
        <defs><filter id="district-soft" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="6" stdDeviation="9" flood-color="var(--ink-deep)" flood-opacity=".08"/></filter><pattern id="district-dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="var(--stone)"/></pattern></defs>
        <rect x="-200" y="-200" width="1400" height="1200" fill="url(#district-dots)" opacity=".7"/>
        <path class="district-map__trunk" d="${smooth(geo.don, 1)}"/><path class="district-map__city" d="${smooth(geo.boundary)}"/>
        <path class="district-map__road" d="${smooth(geo.komsomola + geo.marx, 1)}"/>
        <path class="district-map__water" stroke-width="3.2" d="${smooth(geo.grush)}"/><path class="district-map__water" stroke-width="1.8" opacity=".85" d="${smooth(geo.atyuhta)}"/>
        <path class="district-map__lake" d="${smooth(geo.reservoir)}"/>
        <text class="district-map__water-label" x="545" y="590" transform="rotate(-62 545 590)">р. Грушевка</text>
        <text class="district-map__trunk-label" x="122" y="528" transform="rotate(-57 122 528)">М-4 «ДОН»</text>
        <g transform="translate(${geo.station.join(" ")})"><rect x="-4.5" y="-4.5" width="9" height="9" rx="2" fill="var(--surface)" stroke="var(--ink-soft)" stroke-width="1.4"/><text x="-8" y="4" text-anchor="end" class="district-map__faint">вокзал</text></g>
        
      </svg>
      ${config.edges.map(l => `<span class="district-map__edge district-map__edge--${esc(l.pos)}">${esc(l.text)}</span>`).join("")}
      <span class="district-map__compass" aria-label="Север">С</span>
      <div class="district-map__scale" style="width:${config.projection.scale2km / config.projection.viewBox[2] * 100}%">2 км<i></i></div>
      <a class="district-map__osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© участники OpenStreetMap</a>
      <div class="district-map__office" style="${mapPosition(config.office)}"><span><img src="${ctx.href("assets/brand/domian-d.svg")}" width="17" height="18" alt="Домиан"></span><strong>${esc(config.office.label)}</strong></div>
      ${pins}${complexPins}
    </div>

    <nav class="district-map__chips" aria-label="Районы на карте">${chips}</nav>
    <nav class="district-map__areas" aria-label="Объекты вне точек карты">${extra}</nav>
    <div class="district-map__newbuilds"><div>${complexLinks}</div><a href="${ctx.href("newbuilds.html")}" data-map-regional>Новостройки Ростовской области · ${regional} ЖК →</a></div>
    <div class="district-map__detail" aria-live="polite" aria-atomic="true">
      <div><span class="district-map__kicker" data-district-kicker>${esc(current.kicker)}</span><h2><span data-district-name>${esc(current.name)}</span><small data-district-count>${current.countLabel}</small></h2><p data-district-text>${esc(current.text)}</p><p data-district-types>${esc(initialTypes)}</p><div data-map-preview hidden></div></div>
      <div class="district-map__links"><div data-district-links>${current.links.map(l => `<a href="${esc(l.href)}" data-map-catalog>${esc(l.label)} →</a>`).join("")}</div><a class="district-map__cta" href="#request" data-district-cta data-source-cta="hero_district_map">${current.cta}</a></div>
    </div>
    <script type="application/json" data-district-data>${safeJson(data)}</script>
    <script type="application/json" data-map-meta>${safeJson({ types, totalByType, complexes, regional, catalog })}</script>
  </div>`;
}
