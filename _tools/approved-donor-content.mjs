// A named transport junction in the user-approved Virgo listing is local content,
// not a reference copied from another agency's site. Approve this exact route only.
const hotelId = 'shk-c02-virgo-hotel-m4';
const approvedRoute = /МОСКВА-Шахты-Новошахтинск-Новочеркасск/giu;

export function maskApprovedHotelRoute(file, source) {
  const listingData = file === 'src/data/listings.json' || file === 'dist/assets/data/listings.json';
  const rendered = file.startsWith('dist/') && /\.(?:html|json)$/u.test(file);
  if ((listingData || rendered) && source.includes(hotelId)) {
    return source.replaceAll(approvedRoute, '[approved Virgo junction]');
  }
  return source;
}

// Two editorial comparisons discuss transport to this city. Keep other
// occurrences, including unrelated mentions on the same page, in the audit.
const comparison = 'novocherkassk-ili-rostov-iz-shakht';
const relocation = 'iz-persianovki-kuda-pereehat';
const heading = ['Новочеркасск или Ростов, если часто ездить в Шахты?', 'Новочеркасск ближе к Шахтам. Когда это имеет значение'];
const travel = [...heading, 'Новочеркасск ближе к Шахтам, чем Ростов-на-Дону.',
  'начните с просмотра в Новочеркасске.', 'Между Шахтами и Новочеркасском в расчёте',
  'на линии из Ростова есть Новочеркасск, Каменоломни и Шахтная.',
  'Для сравнения жилья в Новочеркасске и Ростове', 'Main Transport. Маршрут Шахты → Новочеркасск'];
const directions = ['проверьте и четвёртый вариант, Новочеркасск.', 'Сравнить Новочеркасск и Ростов'];
const comparisonOffers = [
  'Новостройки Новочеркасска и Ростова-на-Дону',
  'Получить подборку жилья в Новочеркасске или Ростове',
  'Новочеркасск · ЖК'
];
const comparisonLink = `<a class="text-link offer-more" href="/newbuilds.html?city=${encodeURIComponent('Новочеркасск')}">ЖК · Новочеркасск в каталоге</a>`;
const option = '<option value="Новочеркасск">Новочеркасск</option>';
function maskPhrases(text, phrases) {
  return phrases.reduce((value, phrase) => value.replaceAll(phrase, '[guide geography]'), text);
}
export function maskGuideGeography(file, text) {
  if (file === 'src/guide-offers.mjs') return text.replace("['Ростов-на-Дону','Новочеркасск'].includes(city)", '[guide city choices]');
  if (file === 'src/data/guide-offers.json') {
    return Object.entries(JSON.parse(text)).map(([slug, rule]) => maskPhrases(JSON.stringify(rule),
      slug === comparison ? [...comparisonOffers, '"location":"Новочеркасск"'] : [])).join('\n');
  }
  if (file === 'src/data/guides.json') {
    return JSON.parse(text).map(guide => maskPhrases(JSON.stringify(guide),
      guide.slug === comparison ? travel : guide.slug === relocation ? directions : [])).join('\n');
  }
  if (file === 'dist/guides/index.html') return maskPhrases(text, heading);
  if (file === 'dist/guides/' + comparison + '.html') return maskPhrases(text, [...travel, option, comparisonLink, ...comparisonOffers]);
  if (file === 'dist/guides/' + relocation + '.html') return maskPhrases(text, [...directions, option]);
  return text;
}
