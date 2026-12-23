import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { publicCopy } from '../src/public-copy.mjs';
const read=f=>fs.readFileSync(f,'utf8');

test('all public HTML omits origin badges and legacy caveats including old pages',()=>{
  const files=fs.readdirSync('dist',{recursive:true}).filter(f=>f.endsWith('.html'));
  let count=0;
  for(const file of files){
    const html=read(`dist/${file}`);
    if(html.includes('http-equiv="refresh"'))continue;
    count++;
    // Keep the site-wide check outside the legal text.
    let publicCopy = html.includes('<body data-page-type="legal">')
      ? html.replace(/<article class="legal-content container">[\s\S]+?<\/article>/u, "")
      : html;
    // This sentence compares family commutes, not a disclaimer about a listing.
    if (file.split(/[\\/]/u).at(-1) === 'iz-persianovki-kuda-pereehat.html') {
      const sentence = 'В такой семье самый короткий маршрут одного человека ещё не означает, что удачно переехали все.';
      assert.ok(publicCopy.includes(sentence), file);
      publicCopy = publicCopy.replace(sentence, '');
    }
    assert.doesNotMatch(publicCopy, /Цены объявлений офиса|минимум у половины предложений|Последнее обновление среди этих|Итог сделки зависит|Цены в тексте приведены|Срок ввода дома и срок передачи ключей|Рендеры показывают замысел|Бренд группы не заменяет|Сведения о комплексе проходят проверку|Возможность реализации подтверждается|фотографии очередей сохраняются|Профиль ведётся отдельно/iu, file);
    const regional = /<body data-page-type="(?:newbuild-catalog|newbuild|newbuild-review|developer|developers)"/.test(html);
    if (regional) { assert.doesNotMatch(publicCopy,/Объект из обзора рынка|Объект офиса/iu,file); continue; }
    assert.doesNotMatch(publicCopy,/Объект из обзора рынка|Объект офиса|не гарант|не подтвержда|уточня(?:ет|ют)ся|не является|не являются|не заменя|не означает|не обеща|не показывает|не подменяет|не отменяет|уточняется под рынок/iu,file);
  }
  assert.ok(count>=191);
  for(const file of ['apartments.html','locations/kamenolomni.html'])assert.doesNotMatch(read(`dist/${file}`),/одно название территории|Наличие дороги на карте|Набор вопросов уточняется/u);
});

test('property description formatting preserves original records and technical facts',()=>{
  const source=JSON.parse(read('src/data/listings.json'));
  const output=JSON.parse(read('dist/assets/data/listings.json'));
  const original=JSON.stringify(source);
  for(const item of source.filter(item=>item.verified)){
    const formatted=publicCopy(item.description);
    const detail=read(`dist/listings/${item.id}.html`);
    assert.doesNotMatch(formatted,/уточня(?:ет|ют)ся/iu);
    assert.equal(output.find(x=>x.id===item.id).description,formatted);
    const visibleText=detail.replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/giu,'').replace(/<[^>]+>/gu,' ');
    const escaped=formatted.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
    const normalize=value=>value.replace(/\s+/gu,' ').trim();
    assert.ok(normalize(visibleText).includes(normalize(escaped)),item.id);
    for(const key of ['id','verified','price','area','image'])assert.deepEqual(output.find(x=>x.id===item.id)[key],item[key]);
    for(const key of ['verifiedAt','verifiedBy','provenance','publicationApproval','contentIssues','descriptionOriginal','featuresOriginal'])assert.equal(output.find(x=>x.id===item.id)[key],undefined);
  }
  assert.equal(JSON.stringify(source),original);
  assert.match(source.find(x=>x.id==='shk-h06-city-designer-house').description,/уточняется/u);
  assert.match(read('dist/listings/shk-h06-city-designer-house.html'),/Тип канализации — уточните у агента/u);
  assert.match(read('dist/listings/shk-h01-renovation-house.html'),/Газ не подключён/u);
});
