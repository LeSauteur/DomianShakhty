// The only hand-off between pages is a public listing ID or category.
(function () {
  const key = 'domian.move.target';
  for (const link of document.querySelectorAll('[data-move-id], [data-move-type]')) {
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      try { sessionStorage.setItem(key, link.dataset.moveId || link.dataset.moveType); } catch { /* optional */ }
    });
  }
  const panel = document.getElementById('move');
  if (!panel) return;
  const get = selector => panel.querySelector(selector);
  const type = get('#move-type');
  const target = get('#move-target');
  const items = Array.from(target.options).slice(1);
  const total = get('[data-total]');
  const choices = get('[data-choices]');
  const picked = get('[data-picked]');
  const show = get('[data-show-result]');
  show.addEventListener('click', () => {
    const output = get('.move-result');
    output.focus({preventScroll:true});
    output.scrollIntoView();
  });
  const request = get('[data-request]');
  const form = document.querySelector('form[data-lead-form]');
  const fields = Array.from(panel.querySelectorAll('input'));
  const money = n => n.toLocaleString('ru-RU') + ' ₽';
  const seen = new Set();
  function track(step) {
    if (!seen.has(step)) {
      seen.add(step);
      window.domianTrack?.('move_' + step);
    }
  }
  let wanted = '';
  try {
    if (location.hash === '#move') wanted = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
  } catch { /* storage disabled */ }
  const initial = items.find(o => o.value === wanted);
  if (initial) type.value = initial.dataset.kind;
  else if (wanted === 'apartment') type.value = wanted;

  function setType() {
    target.value = '';
    for (const o of items) o.hidden = o.disabled = o.dataset.kind !== type.value;
  }
  function row(o, caption) {
    const link = document.createElement('a');
    link.href = o.dataset.url;
    link.textContent = o.dataset.title;
    const label = document.createElement('strong');
    label.textContent = money(Number(o.dataset.price)) + ' · ' + caption;
    const group = document.createElement('div');
    group.append(link, label);
    if (o.value !== target.value) {
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.textContent = 'Выбрать';
      pick.addEventListener('click', () => {
        target.value = o.value;
        render();
        target.focus();
      });
      group.append(pick);
    }
    (o.value === target.value ? picked : choices).append(group);
  }
  function render() {
    choices.replaceChildren();
    picked.replaceChildren();
    show.hidden = true;
    request.hidden = true;
    const values = fields.map(field => {
      const raw = field.value.replace(/\s/g, '');
      const valid = /^\d{0,12}$/.test(raw);
      field.setAttribute('aria-invalid', String(!valid));
      return valid ? Number(raw) : NaN;
    });
    const [sale, debt, cost, extra] = values;
    if (values.some(Number.isNaN)) {
      total.textContent = 'Введите целые суммы в рублях, до 12 цифр в каждом поле.';
      return;
    }
    const selected = items.find(o => !o.disabled && o.value === target.value);
    if (!sale) {
      total.textContent = 'Укажите предполагаемую цену продажи, чтобы увидеть варианты.';
      if (selected) row(selected, 'Ваша цель');
      return;
    }
    const net = sale - debt - cost;
    const budget = net + extra;
    const value = document.createElement('b');
    value.textContent = money(budget);
    const status = net < 0 ? 'До погашения обязательств не хватает ' + money(-net) + ' без накоплений.' : 'После продажи останется ' + money(net) + '.';
    total.replaceChildren(value, document.createTextNode(status));
    show.hidden = false;
    track('result');
    if (budget < 0) return;
    const others = items.filter(o => !o.disabled && o !== selected);
    const within = others.filter(o => Number(o.dataset.price) <= budget).slice(-3).reverse();
    const higher = others.find(o => Number(o.dataset.price) > budget);
    const difference = o => {
      const gap = Number(o.dataset.price) - budget;
      return gap > 0 ? 'Доплата ' + money(gap) : gap < 0 ? 'Остаток ' + money(-gap) : 'Без доплаты';
    };
    if (selected) row(selected, 'Ваш выбор. ' + difference(selected));
    within.forEach(o => row(o, difference(o)));
    if (!within.length && (!selected || Number(selected.dataset.price) > budget)) {
      choices.append('В этом бюджете пока нет вариантов. Можно изменить условия или запросить поиск.');
    }
    if (higher) row(higher, difference(higher));
    request.hidden = !form;
    request.textContent = selected ? 'Проверить цену продажи и доплату' : 'Подобрать варианты без доплаты';
  }
  let inserted = '';
  let filledCity = false;
  form?.addEventListener('leave-move', () => {
    const msg = form.elements.message;
    if (inserted) msg.value = msg.value.split('\n').filter(line => line !== inserted).join('\n');
    if (filledCity && !territoryEdited) form.elements.territory.value = '';
    inserted = '';
    filledCity = false;
  });
  request.addEventListener('click', () => {
    const selected = items.find(o => !o.disabled && o.value === target.value);
    const msg = form.elements.message;
    const object = type.value === 'house' ? 'дом' : 'квартиру';
    const line = selected
      ? 'Планирую продать своё жильё и купить ' + object + ' в Шахтах. Прошу проверить цену продажи и доплату за объект ' + new URL(selected.dataset.url, document.querySelector('link[rel=canonical]').href).href
      : 'Планирую продать своё жильё и купить ' + object + ' в Шахтах. Прошу подобрать варианты без доплаты.';
    const manual = msg.value.split('\n').filter(s => !inserted || s !== inserted);
    if (!manual.includes(line)) manual.push(line);
    msg.value = manual.join('\n').trim();
    inserted = line;
    msg.dataset.criteriaPrefilled = 'false';
    form.dispatchEvent(new Event('move-request'));
    if (!form.elements.territory.value && !territoryEdited) {
      form.elements.territory.value = 'Шахты';
      filledCity = true;
    }
    track('request');
    document.getElementById('lead-form-section').scrollIntoView();
    msg.closest('details').open = true;
    msg.focus();
  });
  let territoryEdited = false;
  form?.elements.territory?.addEventListener('change', () => { territoryEdited = true; });
  panel.addEventListener('focusin', () => track('open'));
  get('[data-start]').addEventListener('click', () => fields[0].focus());
  fields.forEach(field => field.addEventListener('input', render));
  target.addEventListener('change', render);
  type.addEventListener('change', () => { setType(); render(); });
  setType();
  if (initial) target.value = initial.value;
  render();
  panel.querySelectorAll('[data-move-fields]').forEach(node => { node.hidden = false; });
})();
