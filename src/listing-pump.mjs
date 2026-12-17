import { messengerShareLinks } from "../assets/js/share-links.js";
import { formConsent } from "./legal.mjs";
import pending from './data/office-pending.json' with { type: 'json' };
import { listingCode, unitPrice, districtFor } from './catalog-pump.mjs';
const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const money = value => `${Number(value).toLocaleString('ru-RU')} ₽`;
export const objectContext = item => `Объект ${listingCode(item)}, ${item.title}, ${Number.isFinite(item.price) ? money(item.price) : 'Цена по запросу'}.`;

export function listingNumbers(item) {
  const unit = unitPrice(item);
  return `<p class="listing-code">Код ${listingCode(item)}</p>${unit ? `<p class="listing-unit-price" data-unit-price="${unit.value}">${money(unit.value)} за ${unit.unit}</p>` : ''}`;
}
export function listingQuestions(item, contacts = pending.messengers) {
  const questions = ['Когда можно посмотреть?', 'Торг уместен?', 'Подходит под ипотеку?'];
  return `<div class="listing-questions" aria-label="Быстрые вопросы" data-object-context="${esc(objectContext(item))}">${questions.map(question => {
    const text = objectContext(item) + ' ' + question;
    const messengerLinks = contacts.publish === true ? ['telegram', 'max'].filter(key => contacts[key]).map(key => {
      // Telegram supports profile links with a draft. MAX's text share opens
      // recipient selection; keep the office contact explicit alongside it.
      const url = new URL(contacts[key]);
      if (key === 'telegram') url.searchParams.set('text', text);
      return `<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer" data-office-messenger="${key}">Офис в ${key === 'max' ? 'MAX' : 'Telegram'}</a>${key === 'max' ? `<a href="https://max.ru/:share?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer">Передать вопрос в MAX</a>` : ''}`;
    }).join('') : '';
    return `<div><button type="button" data-listing-question="${esc(question)}">${esc(question)}</button>${messengerLinks}</div>`;
  }).join('')}</div>`;
}
export function districtLink(ctx, item) {
  const key = districtFor(item);
  return key ? `<a class="text-link" href="${ctx.href(`index.html#district=${key}`)}">Посмотреть район на карте ↗</a>` : '';
}
export function listingCalculator(item) {
  return `<section class="section listing-calculator"><div class="container"><div class="section-heading"><div><p class="eyebrow">Ваши условия</p><h2>Калькулятор платежа</h2></div><p>Введите взнос, срок и ставку, чтобы рассчитать ежемесячный платёж.</p></div><form data-payment-calculator class="payment-calculator"><label>Стоимость, ₽<input name="cost" type="number" value="${item.price}" readonly></label><label>Первоначальный взнос, ₽<input name="down" type="number" min="0" max="${item.price - 1}" step="1" required inputmode="numeric" placeholder="Введите сумму"></label><label>Срок, лет<input name="years" type="number" min="1" max="50" step="1" required inputmode="numeric" placeholder="Введите срок"></label><label>Ставка, % годовых<input name="rate" type="number" min="0" max="100" step="0.01" required inputmode="decimal" placeholder="Введите ставку"></label><p data-payment-note role="status">Введите взнос, срок и ставку.</p><output data-payment-result hidden aria-live="polite"></output></form></div></section>`;
}
export function listingShare(ctx, item) {
  const url = ctx.absolute(`listings/${item.id}.html`);
  const { max, telegram } = messengerShareLinks(url, objectContext(item));
  return `<div class="listing-share" aria-label="Поделиться объектом"><strong>Поделиться</strong><a href="${esc(max)}" target="_blank" rel="noopener noreferrer">MAX</a><a href="${esc(telegram)}" target="_blank" rel="noopener noreferrer">Telegram</a><button type="button" data-copy-listing="${esc(url)}">Скопировать ссылку</button><span data-copy-status role="status"></span></div>`;
}
export function viewingForm(ctx, item, { phoneMarkup } = {}) {
  const category = ['garage','parking-space'].includes(item.type) ? 'garage-parking' : item.type === 'commercial' ? 'commercial' : item.type === 'land' ? 'land' : item.type.startsWith('apartment') ? 'apartment' : 'house';
  return `<section class="lead-section" id="lead-form-section"><div class="container lead-layout"><div><p class="eyebrow">Код ${listingCode(item)}</p><h2>Записаться на просмотр</h2><p>Оставьте телефон. Агент уточнит, когда вам удобно посмотреть объект</p><div class="direct-contact">${phoneMarkup || `<a href="${ctx.site.phoneHref}" data-analytics="phone_click">${esc(ctx.site.phone)}</a>`}</div></div><form class="lead-form viewing-form" data-lead-form data-lead-compact data-viewing-form data-source-cta="listing_viewing" data-origin-page="listings/${esc(item.id)}.html" method="post" novalidate><p data-lead-fallback><a class="text-link" href="${ctx.href('contacts.html')}">Связаться с офисом по объекту</a> · Код ${listingCode(item)}</p><fieldset data-lead-fields disabled><div class="honeypot" aria-hidden="true"><label>Не заполняйте<input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off"></label></div><input type="hidden" name="service" value="${esc(item.type)}"><input type="hidden" name="goal" value="buy"><input type="hidden" name="property_type" value="${category}"><input type="hidden" name="listing_id" value="${esc(item.id)}"><input type="hidden" name="territory" value="${esc(ctx.locations.find(l => l.slug === item.location)?.name || '')}"><input type="hidden" name="market" value="${['house-new','new-house','house-builder','apartment-newbuild'].includes(item.type) ? 'primary' : ['house-secondary','resale-house','apartment-secondary'].includes(item.type) ? 'secondary' : ''}"><label>Телефон<input name="phone" type="tel" autocomplete="tel" inputmode="tel" required placeholder="+7 999 123-45-67"></label><label>Запрос<select name="listing_request"><option value="viewing">Просмотр объекта</option><option value="similar">Подбор похожих вариантов</option></select></label><details class="wishes"><summary>Уточнить пожелания</summary><fieldset class="viewing-days"><legend>День просмотра</legend><div data-viewing-days></div><input type="hidden" name="viewing_date"></fieldset><label>Удобное время<select name="viewing_time"><option value="">Обсудить</option><option>Как можно быстрее</option><option>Утро</option><option>День</option><option>Вечер</option></select></label><label class="lead-form__message">Комментарий<textarea name="message" rows="4">${esc(objectContext(item))}</textarea></label></details>${formConsent(ctx)}<p class="form-status" data-form-status role="status" hidden></p><button class="button button--primary" type="submit">Запросить просмотр</button></fieldset></form></div></section>`;
}
