import { isAvailableListing } from './listing-search.mjs';

export const moveEligible = item => isAvailableListing(item) && item.location === 'shakhty'
  && ['house-secondary', 'apartment-secondary'].includes(item.type)
  && Number.isSafeInteger(item.price) && item.price > 0 && Boolean(item.id);

export function inventory(items) {
  return [...new Map(items.filter(moveEligible).map(i => [i.id, i])).values()]
    .sort((a,b) => a.price - b.price || a.id.localeCompare(b.id));
}

const money = n => n.toLocaleString('ru-RU') + ' ₽';
const proof = 'Офис на Маяковского · В топ-10 офисов по продажам · 60+ сделок в месяц';
const movePath = 'sell.html#move';
export function entry(ctx, key, esc, item) {
  const url = ctx.href(movePath);
  if (item) return moveEligible(item)
    ? `<a class="text-link move-link" data-move-id="${esc(item.id)}" href="${url}">Сколько доплатить, если продам своё жильё?</a>` : '';
  const label = {
    home:'Сколько нужно доплатить за переезд?',
    'houses.html':'Рассчитать доплату за дом после продажи квартиры',
    'apartments.html':'Продать квартиру и переехать в другую'
  }[key];
  if (!label) return '';
  return `<div class="move-entry">${key === 'home' ? `<p>${proof}</p>` : ''}
    <a class="text-link" href="${url}" data-move-type="${key === 'apartments.html' ? 'apartment' : 'house'}">${label}</a></div>`;
}

export function priceStats(listings, type) {
  const items = inventory(listings).filter(item => item.type === type);
  const count = items.length;
  const mid = Math.floor(count / 2);
  const median = count < 5 ? null : count % 2 ? items[mid].price : (items[mid - 1].price + items[mid].price) / 2;
  const date = items.map(i => i.updatedAt).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)
    && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d)).sort().at(-1);
  return { count, median, date };
}

export function priceSummary(ctx, path) {
  const groups = [
    ['apartments.html', 'apartment-secondary', 'Вторичные квартиры'],
    ['houses.html', 'house-secondary', 'Дома на вторичном рынке']
  ].filter(([url]) => !path || path === url);
  const stats = groups.map(([url, type, label]) => ({ url, label, ...priceStats(ctx.listings, type) }));
  const rows = stats.map(({ url, label, count, median, date }) => {
    const noun = new Intl.PluralRules('ru').select(count);
    const unit = { one: 'предложение', few: 'предложения' }[noun] || 'предложений';
    const link = path ? '#lead-form-section' : ctx.href(url);
    return `<div><a class="text-link" href="${link}">${label} в Шахтах · ${count} ${unit}${median ? ' · медиана цены ' + money(median) : ' · Запросить подбор'}</a>
      ${date ? `<small>Последнее обновление среди этих объявлений · ${date.split('-').reverse().join('.')}</small>` : ''}</div>`;
  });
  return `<div class="price-summary"><strong>Весь каталог офиса · без учёта фильтров</strong>
    ${rows.join('')}<p>Цены объявлений офиса. ${stats.some(s => s.median) ? 'Как минимум у половины предложений цена не выше медианы и как минимум у половины не ниже. ' : ''}Итог сделки зависит от объекта.</p></div>`;
}

function source(items) {
  const date = items.map(i => i.updatedAt).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().at(-1);
  return `Домиан · Шахты на Маяковского. Вторичное жильё в каталоге офиса.${date ? ' Последнее обновление среди этих записей ' + date.split('-').reverse().join('.') + '.' : ''} Указаны цены предложений. Наличие и итоговую стоимость уточните у агента.`;
}

export function budgetSummary(ctx, esc) {
  const items = inventory(ctx.listings).filter(i => i.price <= 3000000);
  if (!items.length) return '';
  const groups = [['house-secondary','Дома'], ['apartment-secondary','Квартиры']].map(([type, label]) => {
    const group = items.filter(i => i.type === type);
    const example = group.at(-1);
    return `<div><strong>${label} · ${group.length}</strong>${example
      ? `<a href="${ctx.href('listings/'+example.id+'.html')}">${esc(example.title)} · ${money(example.price)}</a>`
      : '<span>Уточните поступления у агента</span>'}</div>`;
  });
  return `<section class="container move-summary"><h2>Что можно купить в Шахтах до 3 млн ₽?</h2>
    <div class="move-pair">${groups.join('')}</div><a class="text-link" href="#choice-guide">Дом или квартира в этом бюджете? Читать разбор ↓</a><p>${source(items)}</p>
    <a class="text-link" href="${ctx.href(movePath)}">Сравнить с деньгами от продажи своего жилья</a></section>`;
}

export function movePanel(ctx, esc) {
  const items = inventory(ctx.listings);
  const houses = items.filter(i => i.type === 'house-secondary');
  const example = houses.find(i => i.price > 2500000) || houses.at(-1);
  const link = i => ctx.href('listings/'+i.id+'.html');
  const gap = example ? example.price - 2500000 : 0;
  const estimate = example ? `<p>Если продать квартиру за 3 млн ₽ и погасить 500 тыс. ₽ долга, останется 2,5 млн ₽ до прочих расходов.
    <a href="${link(example)}">${esc(example.title)}</a> стоит ${money(example.price)}.
    ${gap > 0 ? 'Понадобится ещё '+money(gap) : gap < 0 ? 'Останется '+money(-gap) : 'Доплата не нужна'}.</p>` : '';
  const fields = [['sale','Ожидаемая цена продажи, ₽','Например, 3 000 000'],['debt','Остаток долга, ₽','Не задан'],['cost','Расходы на продажу, ₽','Не заданы'],['extra','Добавлю из накоплений, ₽','Не задано']];
  return `<section class="container move" id="move" aria-labelledby="move-title">
    <p class="eyebrow">Переезд в Шахтах</p>
    <h2 id="move-title">Продать квартиру и купить дом в Шахтах. Сколько доплатить?</h2>
    <p>Из цены нового жилья вычтите деньги от продажи после погашения долга и расходов, а также свои накопления.</p>
    <div class="move-grid">
      <div class="move-inputs">
        <strong>Пример расчёта</strong>${estimate}
        <div data-move-fields hidden>
          <button type="button" class="text-link" data-start>Рассчитать для себя</button>
          <div class="move-pair">${fields.map(([id,label,hint]) => `<label>${label}<input autocomplete="off" inputmode="numeric" id="move-${id}" placeholder="${hint}" ${id === 'sale' ? 'required' : ''}></label>`).join('')}</div>
          <small>Нужна только цена продажи. Пустые дополнительные поля считаем равными нулю. Проверьте расходы, включая возможную комиссию и налоги.</small>
          <label>Что хотите купить?<select id="move-type"><option value="house">Дом</option><option value="apartment">Квартиру</option></select></label>
          <label>Цель переезда<select id="move-target"><option value="">Подобрать по бюджету</option>${items.map(i=>`<option value="${esc(i.id)}" data-kind="${i.type.split('-')[0]}" data-url="${link(i)}" data-price="${i.price}" data-title="${esc(i.title)}">${money(i.price)} · ${esc(i.title)}</option>`).join('')}</select></label>
        </div>
        <a class="text-link" href="${ctx.href('valuation.html')}">Не знаю цену своей квартиры</a>
        <button type="button" class="button button--primary" data-show-result hidden>Посмотреть расчёт</button>
      </div>
      <div class="move-result" tabindex="-1">
        <div data-move-fields hidden><span>Бюджет покупки</span>
          <div role="status" aria-live="polite" data-total></div>
          <div data-picked></div>
          <button type="button" class="button button--primary" data-request hidden></button>
          <small>В комментарий попадёт задача и выбранный объект. Суммы расчёта останутся на этом экране.</small>
          <div data-choices></div>
        </div>
        <p>${proof}</p><a href="${ctx.href('team/index.html')}">Команда офиса</a>
      </div>
    </div>
    ${items.length ? `<p class="move-source">${source(items)}</p>` : ''}
    <details><summary>Как согласовать продажу и покупку до задатка?</summary>
      <p>Сначала сравните предложения по своему жилью и уточните остаток долга. Если покупатель предложит на 150 тыс. ₽ меньше, при прочих равных потребуется ещё 150 тыс. ₽. Проверьте второй сценарий в расчёте.</p>
      <p>Согласуйте даты расчётов, освобождения квартиры и передачи ключей. До задатка обсудите условия на случай задержки продажи. Для дома отдельно проверьте <a href="${ctx.href('guides/dom-i-uchastok-chto-proverit.html')}">документы на дом и участок</a>.</p>
    </details>
  </section>`;
}
