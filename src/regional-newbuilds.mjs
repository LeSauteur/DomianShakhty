import { activeNewbuilds, publishedNewbuilds, isPublishedNewbuild, constructionLabels, salesLabels, developerPath, hasCurrentPrice } from './newbuilds.mjs';

const esc = (v = '') => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const projectPath = item => `newbuilds/${item.slug}.html`;
const money = v => `${new Intl.NumberFormat('ru-RU').format(v)} ₽`;
const price = currentPrice => currentPrice ? `от ${money(currentPrice.value)}` : 'Уточняйте стоимость';
const date = v => v ? new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'long', year:'numeric'}).format(new Date(`${v}T12:00:00Z`)) : 'уточняется';
const company = (ctx, i) => ctx.developers?.items.find(d => d.id === i.developerId && d.verified);
const companyLink = (ctx, i) => {const d = company(ctx, i); return d ? `<a href="${ctx.href(developerPath(d))}">${esc(d.name)}</a>` : esc(i.developer || 'Уточняется');};
const sourceLinks = sources => `<ul class="regional-sources">${sources.map((s, i) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title || (s.type === 'registry' ? 'ЕИСЖС: сведения о доме' : new URL(s.url).hostname))}</a>${s.checkedAt ? ` · проверено ${date(s.checkedAt)}` : ''}${s.note ? `<p>${esc(s.note)}</p>` : ''}</li>`).join('')}</ul>`;
const image = (ctx, media, api, opts = {}) => media?.src ? api.catalogPicture(ctx, media, opts) : '';

export function renderRegionalCard(ctx, i, api, { compact = false, compare = false } = {}) {
  if (!isPublishedNewbuild(i)) throw new Error(`Cannot render unpublished newbuild card: ${i.slug}`);
  const currentPrice = hasCurrentPrice(i) ? i.price : null;
  const priceNote = currentPrice?.validUntil
    ? `<small>Акция до ${date(currentPrice.validUntil)} включительно.</small><small>${esc(currentPrice.scope || 'Цена действует на отдельные предложения. Условия уточняются.')}</small>`
    : currentPrice ? `<small>На ${date(currentPrice.checkedAt)}</small>` : '';
  const facts = [['Застройщик',companyLink(ctx,i),true],['Строительство',constructionLabels[i.construction.status],i.construction.status!=='unknown'],['Срок сдачи',esc(i.deadline || 'Уточняется'),!!i.deadline && i.deadline!=='Уточняется'],['Класс',esc(i.class || 'Уточняется'),!!i.class]].filter(([, , known])=>!compact || known);
  return `<article class="product-card" data-product-card data-city="${esc(i.city)}" data-builder="${esc(i.developerId)}" data-status="${esc(i.construction.status)}" data-sales="${esc(i.sales.status)}" data-class="${esc(i.class || 'unknown')}" data-completeness="${esc(i.completeness.state)}" data-search="${esc([i.title, i.city, i.address, i.developer].filter(Boolean).join(' ').toLocaleLowerCase('ru-RU'))}">
    <a class="product-card__media" href="${ctx.href(projectPath(i))}">${image(ctx, i.cover, api, {sizes:'(max-width: 760px) calc(100vw - 32px), (max-width: 1100px) 46vw, 31vw'})}<span class="product-quality ${i.sales.status === 'confirmed' ? 'is-complete' : 'is-review'}">${i.sales.status === 'confirmed' ? 'Продажи подтверждены' : salesLabels[i.sales.status]}</span></a>
    <div class="product-card__body"><p class="product-card__eyebrow">${esc(i.city)}</p><h3><a href="${ctx.href(projectPath(i))}">${esc(i.title)}</a></h3><div class="product-card__price-row"><strong class="product-card__price">${price(currentPrice)}</strong>${priceNote}</div>
    ${compare ? `<button type="button" class="complex-toggle" aria-pressed="false" data-complex="${esc(i.slug)}" hidden>Сравнить</button>` : ""}<dl class="product-card__facts">${facts.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl><a class="product-card__cta" href="${ctx.href(projectPath(i))}">О жилом комплексе <span aria-hidden="true">↗</span></a></div></article>`;
}

export function renderRegionalNewbuilds(ctx, api) {
  const items = activeNewbuilds(ctx.newbuilds), all = publishedNewbuilds(ctx.newbuilds), archived = all.filter(i => !items.includes(i));
  const cities = [...new Set(items.map(i => i.city))].sort((a,b) => a.localeCompare(b,'ru'));
  const developers = ctx.developers.items.filter(d => d.verified && items.some(i => i.developerId === d.id)).sort((a,b) => a.name.localeCompare(b.name,'ru'));
  const classes = [...new Set(items.map(i => i.class).filter(Boolean))].sort();
  const page = {path:'newbuilds.html', pageType:'newbuild-catalog', title:'Новостройки Ростовской области — каталог ЖК | Домиан Шахты', description:'Сравните жилые комплексы Ростова-на-Дону и городов Ростовской области: застройщики, фотографии, планировки, сроки и наличие. Подбор без дополнительной комиссии агентству.', eyebrow:'Домиан · Вся Ростовская область', h1:'Новостройки Ростовской области', lead:'Выберите город и ориентир по бюджету. Уточним у застройщиков, какие квартиры доступны и что входит в стоимость', primaryCta:{label:'Подобрать квартиру в новостройке',href:'#lead-form-section'}, secondaryCta:{label:'Выбрать жилой комплекс',href:'#newbuild-catalog'}, heroFacts:[`${items.length} жилых комплексов`,`${cities.length} городов и территорий`,'Подбор без дополнительной комиссии агентству'], catalogMedia:items.find(i=>i.slug==='puls')?.cover,heroMediaLabel:'ЖК Пульс · фото застройщика',heroMediaLocation:'Батайск · Ростовская область'};
  const select = (name,label,options,empty) => `<label><span>${label}</span><select name="${name}"><option value="">${empty}</option>${options.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>`;
  const comparison = items.map(i => ({
    id: i.slug, title: i.title, city: i.city,
    facts: { Город: i.city, Район: i.district, Застройщик: company(ctx,i)?.name || i.developer,
      Срок: i.deadline, Наличие: salesLabels[i.sales.status], Цена: hasCurrentPrice(i) ? price(i.price) : null,
      Планировки: i.floorplans?.some(p => p.src) ? 'Опубликованы' : null }
  }));
  const filters = `<section class="section product-catalog-section" id="newbuild-catalog" data-product-catalog="newbuilds"><div class="container"><div class="product-catalog__heading"><div><p class="eyebrow">Выберите место для жизни</p><h2>Жилые комплексы области</h2></div><p>Статус дома и наличие квартир показаны отдельно. Условия покупки уточняются по конкретному корпусу и квартире.</p></div><form class="product-filters product-filters--regional" data-product-filters role="search"><label class="regional-search"><span>Поиск по названию или адресу</span><input type="search" name="query" placeholder="Название ЖК, город или застройщик"></label>${select('city','Город',cities.map(c=>[c,c]),'Все города')}${select('builder','Застройщик',developers.map(d=>[d.id,d.name]),'Все застройщики')}${select('status','Строительство',Object.entries(constructionLabels).filter(([v])=>!['cancelled','suspended'].includes(v)),'Любой статус')}${select('class','Класс жилья',classes.map(c=>[c,c]),'Любой класс')}${select('sales','Наличие квартир',[['confirmed','Продажи подтверждены'],['unknown','Наличие уточняется']],'Любое')}
  <button class="button button--ghost" type="reset">Сбросить</button></form><p class="product-catalog__count" aria-live="polite">Показано <strong data-product-count>${items.length}</strong> из ${items.length}</p><section class="complex-compare" id="complex-compare" data-complex-comparison="${esc(JSON.stringify(comparison))}" hidden>
    <h3 tabindex="-1">Сравнение ЖК</h3><p role="status"></p><div class="complex-list"></div>
    <button class="text-link" type="button" data-clear>Очистить</button>
    <a class="button button--primary" href="#lead-form-section">Запросить сравнение выбранных ЖК</a>
  </section><div class="product-grid" data-product-grid>${items.map(i=>renderRegionalCard(ctx,i,api,{compare:true})).join('')}</div><div class="product-empty" data-product-empty hidden><h3>По этим условиям комплексов не найдено</h3><p><a href="#lead-form-section">Что обязательно должно быть в новом жилье?</a> Укажите бюджет, район и одно условие, без которого вариант не подойдёт. Например, спальня на первом этаже или дорога до работы без машины.</p></div></div></section>`;
  const archive = archived.length ? `<section class="section"><div class="container"><details class="regional-archive"><summary>Завершённые продажи и другие статусы · ${archived.length}</summary><p>Эти комплексы сохранены как справочная информация. Они не представлены как действующие предложения от застройщика.</p><ul>${archived.map(i=>`<li><a href="${ctx.href(projectPath(i))}">${esc(i.title)}</a> · ${esc(i.city)} · ${salesLabels[i.sales.status]} · ${constructionLabels[i.construction.status]}</li>`).join('')}</ul></details></div></section>` : '';
  const local = (ctx.localComplexes || []).filter(i=>i.publish === true && i.officeSells === true);
  const localSection = local.length ? `<section class="section section--stone"><div class="container"><p class="eyebrow">Рядом с нашим офисом</p><h2>Новостройки Шахт</h2><div class="editorial-grid">${local.map(i=>`<article class="editorial-card"><h3><a href="${ctx.href('zhk-'+i.slug+'.html')}">${esc(i.name)}</a></h3><p>${esc(i.address)}</p><p>${esc(i.hubDescription)}</p><a class="text-link" href="${ctx.href('zhk-'+i.slug+'.html')}">О комплексе ↗</a></article>`).join('')}</div><a class="text-link" href="${ctx.href('novostroyki-shakhty.html')}">Каталог Шахт и Каменоломен ↗</a></div></section>` : '';
  const body = `${api.hero(ctx,page)}<section class="regional-intro"><div class="container"><p>Подбор для покупателя — <strong>без дополнительной комиссии агентству</strong>. Наличие и условия покупки проверяются по выбранному ЖК.</p><a class="text-link" href="${ctx.href('novostroyki-shakhty.html')}">Новостройки Шахт и Каменоломен ↗</a><a class="text-link" href="${ctx.href('developers/index.html')}">Все застройщики ↗</a></div></section>${filters}${archive}${localSection}${api.leadForm(ctx,{territories:[...new Set([...cities,...ctx.locations.map(l=>l.name)])],type:'apartment-newbuild',goal:'buy',propertyType:'apartment',market:'primary',sourceCta:page.primaryCta.label,title:'Какую квартиру вы ищете?',text:'Оставьте телефон. Если уже знаете город, бюджет и число комнат, укажите их в пожеланиях'})}`;
  return api.layout(ctx,page,body,{active:'newbuilds',breadcrumbs:[{label:'Главная',href:''},{label:'Новостройки',href:page.path}]});
}

export function renderRegionalNewbuild(ctx,i,api) {
  if(!isPublishedNewbuild(i)) {
    const page={path:projectPath(i),pageType:'newbuild-review',noindex:true,title:`${i.title} — информация уточняется | Домиан Шахты`,description:`Сведения о жилом комплексе ${i.title} проходят проверку. Обратитесь в офис Домиан в Шахтах за актуальным подбором.`,h1:i.title};
    return api.layout(ctx,page,`<section class="section"><div class="container prose"><p class="eyebrow">Информация уточняется</p><h1>${esc(i.title)}</h1><p>Сведения о комплексе проходят проверку. Офис уточнит расположение, застройщика и актуальное наличие квартир перед подбором.</p><a class="button button--primary" href="${ctx.href('newbuilds.html')}">Проверенные жилые комплексы</a><a class="text-link" href="${ctx.href('contacts.html')}">Связаться с офисом</a></div></section>`,{active:'newbuilds',breadcrumbs:[{label:'Главная',href:''},{label:'Новостройки',href:'newbuilds.html'},{label:i.title,href:page.path}]});
  }
  const d=company(ctx,i);
  const floorplans = (i.floorplans || []).filter(plan => plan.src);
  const hasFloorplans = floorplans.length > 0;
  const currentPrice = hasCurrentPrice(i) ? i.price : null;
  const projectName = /^ЖК\s/iu.test(i.title) ? i.title : `ЖК ${i.title}`;
  const projectPlace = i.title.toLocaleLowerCase('ru').includes(i.city.toLocaleLowerCase('ru'))
    ? projectName : `${projectName}, ${i.city}`;
  const developerName = d?.name || i.developer;
  const address = i.address?.split(', ').filter(part => part.toLocaleLowerCase('ru') !== i.city.toLocaleLowerCase('ru')).join(', ');
  const addressOrDeveloper = address || `Застройщик ${developerName}`;
  const titleFact = i.deadline === 'Сдан' ? constructionLabels.ready
    : i.deadlineEvidence && /^(?:От )?[IVX]+ квартала? \d{4}(?:, [^;]+)?$/u.test(i.deadline) ? i.deadline
    : addressOrDeveloper;
  const construction = constructionLabels[i.construction.status];
  const availability = salesLabels[i.sales.status];
  const page = {
    path: projectPath(i), pageType: 'newbuild', h1: i.title,
    title: `${projectPlace} | ${hasFloorplans ? 'Планировки и условия покупки' : titleFact} | Домиан`,
    description: `${projectPlace}. ${construction}. ${availability}. ${addressOrDeveloper}. ${hasFloorplans ? 'Планировки квартир. ' : ''}Подбор квартиры через Домиан.`,
    serviceName: `Подбор квартиры — ${projectName}`, serviceCity: i.city,
    ogImage: i.cover?.src, ogWidth: i.cover?.width, ogHeight: i.cover?.height, ogAlt: i.cover?.alt
  };
  const closed = ['completed','secondary_only'].includes(i.sales.status) || ['suspended','cancelled'].includes(i.construction.status);
  const availabilityAction = closed ? 'Подобрать другие ЖК в этом городе'
    : i.sales.status === 'unknown' ? 'Проверить наличие квартир' : 'Уточнить цены и планировки в ' + i.title;
  const explanation = closed ? 'Обсудим другие комплексы в этом городе.'
    : i.sales.status === 'unknown' ? 'Сначала уточним, ведутся ли продажи в этом комплексе'
    : 'Уточним, какие квартиры есть в продаже, сколько они стоят и какие планировки доступны у застройщика';
  const legalEntities=(d?.legalEntities || []).filter(e=>(i.legalDeveloperIds || []).includes(e.id));
  const facts=[['Город',i.city],['Район',i.district],['Адрес',i.address || 'Уточняется'],['Класс жилья',i.class || 'Уточняется'],['Строительство',construction],['Наличие',availability],['Срок сдачи',i.deadline || 'Уточняется']];
  const gallery=[...new Map((i.images||[]).filter(m=>m.src!==i.cover?.src && m.type!=='masterplan').map(m=>[m.src,m])).values()];
  const figure=(m,plan=false)=>`<figure><a href="${ctx.href(m.src)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(m.alt)} — открыть крупнее">${image(ctx,m,api,{sizes:'(max-width: 760px) calc(100vw - 32px), 45vw',fit:plan?'contain':'cover'})}</a><figcaption>${esc(m.alt)}${m.source_url?` · <a href="${esc(m.source_url)}" target="_blank" rel="noopener noreferrer">Источник изображения</a>`:''}</figcaption></figure>`;
  const body=`<header class="catalog-detail__hero"><div class="container catalog-detail__hero-layout"><div><p class="eyebrow">${esc(i.city)} · ${construction}</p><h1>${esc(i.title)}</h1><p>${esc(i.description)}</p><p class="regional-availability">${availability}</p><div class="catalog-detail__price"><span>Стоимость квартиры</span><strong>${price(currentPrice)}</strong><small>${currentPrice ? `Проверено ${date(currentPrice.checkedAt)}. ${esc(currentPrice.scope || 'Условия конкретной квартиры уточняются.')}` : 'Цена уточняется у застройщика'}</small></div><div class="hero-actions"><a class="button button--primary" href="#lead-form-section">${esc(availabilityAction)}</a><a class="button button--ghost" href="${ctx.href('newbuilds.html')}">К каталогу</a></div></div><div class="catalog-detail__media">${image(ctx,i.cover,api,{priority:true,sizes:'(max-width: 820px) calc(100vw - 32px), 52vw'})}</div></div></header>
  <section class="section"><div class="container catalog-detail__facts"><div><p class="eyebrow">Характеристики</p><h2>О жилом комплексе</h2><p>Проверено ${date(i.checkedAt)}. Срок ввода дома и срок передачи ключей могут различаться. Для нескольких очередей сроки уточняются по корпусу.</p></div><dl>${facts.map(([k,v])=>v?`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`:'').join('')}<div><dt>Застройщик</dt><dd>${companyLink(ctx,i)}</dd></div>${legalEntities.map(e=>`<div><dt>Юридический застройщик</dt><dd>${esc(e.name)}${e.inn?` · ИНН ${esc(e.inn)}`:''}</dd></div>`).join('')}${i.areas?.min?`<div><dt>Площади квартир</dt><dd>${esc(i.areas.min)}${i.areas.max?`–${esc(i.areas.max)}`:''} м²</dd></div>`:''}</dl></div></section>
  ${i.features?.length?`<section class="section section--stone"><div class="container"><h2>Особенности комплекса</h2><ul class="product-feature-list">${i.features.map(f=>`<li>${esc(f)}</li>`).join('')}</ul></div></section>`:''}
  ${gallery.length?`<section class="section catalog-gallery"><div class="container"><p class="eyebrow">Галерея</p><h2>Архитектура и территория</h2><p>Рендеры показывают замысел проекта; состояние выбранного корпуса уточняется отдельно.</p><div class="catalog-gallery__grid">${gallery.map(m => figure(m)).join('')}</div></div></section>`:''}
${(i.images||[]).some(m=>m.type==='masterplan')?`<section class="section"><div class="container"><h2>Генеральный план</h2><div class="catalog-plan-grid">${i.images.filter(m=>m.type==='masterplan').map(m => figure(m, true)).join('')}</div></div></section>`:''}
  <section class="section section--stone"><div class="container"><h2>Планировки квартир</h2>${hasFloorplans ? `<p>Примеры планировок не подтверждают наличие конкретной квартиры.</p><div class="catalog-plan-grid">${floorplans.map(m => figure(m, true)).join('')}</div>` : '<p>Планировки на сайте пока не опубликованы</p>'}</div></section>
  ${d?`<section class="section"><div class="container regional-developer"><div><p class="eyebrow">О застройщике</p><h2>${esc(d.name)}</h2><p>${esc(d.description)}</p><a class="button button--ghost" href="${ctx.href(developerPath(d))}">Профиль и проекты компании</a></div>${d.logo?image(ctx,d.logo,api,{fit:'contain'}):''}</div></section>`:''}
  <section class="section section--stone"><div class="container prose"><h2>Сведения и документы</h2>${i.officialUrl?`<p><a href="${esc(i.officialUrl)}" target="_blank" rel="noopener noreferrer">Сайт проекта или застройщика ↗</a></p>`:''}${sourceLinks(i.sources || [])}${i.reviewNotes?.length?`<p>${esc(i.reviewNotes.join(' '))}</p>`:''}</div></section>
  ${api.leadForm(ctx,{territories:[i.city,...ctx.locations.map(l=>l.name).filter(n=>n!==i.city)],territory:i.city,type:'apartment-newbuild',goal:'buy',propertyType:'apartment',market:'primary',originPage:page.path,kicker:i.title,title:'Оставить заявку',sourceCta:availabilityAction,text:explanation,submit:closed ? 'Подобрать другие ЖК в этом городе' : i.sales.status === 'unknown' ? 'Проверить наличие квартир' : 'Уточнить цены и планировки'})}`;
  return api.layout(ctx,page,body,{active:'newbuilds',breadcrumbs:[{label:'Главная',href:''},{label:'Новостройки',href:'newbuilds.html'},{label:i.title,href:page.path}]});
}

export function renderDevelopers(ctx,api,developer=null) {
  const all=publishedNewbuilds(ctx.newbuilds);
  const page=developer?{path:developerPath(developer),pageType:'developer',title:`${developer.name} — застройщик и жилые комплексы | Домиан Шахты`,description:`${developer.name}: сведения о компании, юридические застройщики, документы и жилые комплексы Ростовской области. Подбор квартиры через Домиан в Шахтах.`,h1:developer.name}:{path:'developers/index.html',pageType:'developers',title:'Застройщики Ростовской области — компании и ЖК | Домиан Шахты',description:'Профили застройщиков Ростовской области: компании, юридические лица, источники и жилые комплексы. Сравните проекты и обратитесь за подбором квартиры.',h1:'Застройщики Ростовской области'};
  const cards=developer?all.filter(i=>i.developerId===developer.id):[];
  if (developer && !cards.length) page.noindex = true;
  const details=developer?`<p>${esc(developer.description)}</p>${developer.website?`<a class="text-link" href="${esc(developer.website)}" target="_blank" rel="noopener noreferrer">Официальный сайт ↗</a>`:''}<p>${esc((developer.cities||[]).join(' · '))}</p>`:'<p>Познакомьтесь с компаниями и сравните их проекты. Бренд группы и юридический застройщик конкретного корпуса указаны отдельно.</p>';
  const companies=developer?`<section class="section"><div class="container prose"><h2>Юридические сведения</h2><p>Бренд группы не заменяет юридическое лицо в договоре. Застройщика выбранного корпуса нужно сверить с его проектной декларацией.</p>${developer.legalEntities?.length?developer.legalEntities.map(e=>`<article><h3>${esc(e.name)}</h3><dl>${[['ИНН',e.inn],['ОГРН',e.ogrn]].map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v || 'Уточняется')}</dd></div>`).join('')}</dl>${sourceLinks(e.sources)}</article>`).join(''):'<p>Полное юридическое наименование и реквизиты уточняются по документам конкретного корпуса.</p>'}<h2>Материалы компании</h2>${sourceLinks(developer.sources || [])}</div></section><section class="section section--stone"><div class="container"><h2>Жилые комплексы ${esc(developer.name)}</h2><div class="product-grid">${cards.map(i=>renderRegionalCard(ctx,i,api)).join('')}</div></div></section>`:`<section class="section"><div class="container regional-developers-grid">${ctx.developers.items.filter(d=>d.verified && all.some(i=>i.developerId===d.id)).map(d=>`<article class="editorial-card">${d.logo?image(ctx,d.logo,api,{fit:'contain'}):''}<h2><a href="${ctx.href(developerPath(d))}">${esc(d.name)}</a></h2><p>${esc(d.description)}</p><p>${all.filter(i=>i.developerId===d.id).length} ЖК в каталоге</p><a class="text-link" href="${ctx.href(developerPath(d))}">Проекты и документы ↗</a></article>`).join('')}</div></section>`;
  const body=`<header class="section regional-company-hero"><div class="container"><p class="eyebrow">Домиан · Застройщики</p><h1>${esc(page.h1)}</h1>${details}<a class="text-link" href="${ctx.href('newbuilds.html')}">Каталог новостроек ↗</a></div></header>${companies}`;
  return api.layout(ctx,page,body,{active:'newbuilds',breadcrumbs:[{label:'Главная',href:''},{label:'Новостройки',href:'newbuilds.html'},{label:'Застройщики',href:'developers/index.html'},...(developer?[{label:developer.name,href:page.path}]:[])]});
}
