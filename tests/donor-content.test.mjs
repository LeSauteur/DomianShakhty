import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { maskApprovedHotelRoute, maskGuideGeography } from '../_tools/approved-donor-content.mjs';

test('approved hotel junction does not exempt unrelated donor mentions or unrelated files',()=>{
  const city='\u041d\u043e\u0432\u043e\u0447\u0435\u0440\u043a\u0430\u0441\u0441\u043a';
  const hotel=JSON.parse(fs.readFileSync('src/data/listings.json','utf8')).find(x=>x.id==='shk-c02-virgo-hotel-m4');
  const source=JSON.stringify(hotel);
  assert.ok(source.includes(city));
  assert.ok(!maskApprovedHotelRoute('src/data/listings.json',source).includes(city));
  assert.ok(!maskApprovedHotelRoute('dist/commercial.html',source).includes(city));
  assert.ok(!maskApprovedHotelRoute('dist/commercial.html',source.toLowerCase()).includes(city.toLowerCase()));
  assert.equal(maskApprovedHotelRoute('src/unrelated.mjs',source),source);
  assert.ok(maskApprovedHotelRoute('dist/commercial.html',source+' '+city).includes(city));
  const unrelated=hotel.description;
  assert.equal(maskApprovedHotelRoute('dist/other.html',unrelated),unrelated);
});

test('guide comparison permits the specific travel question only on relevant routes', () => {
  const guide = JSON.parse(fs.readFileSync('src/data/guides.json','utf8')).find(g => g.slug === 'novocherkassk-ili-rostov-iz-shakht');
  const city = guide.title.split(' ')[0];
  const page = 'dist/guides/' + guide.slug + '.html';
  assert.ok(!maskGuideGeography(page,guide.title).includes(city));
  assert.equal(maskGuideGeography('dist/contacts.html',guide.title),guide.title);
  assert.ok(maskGuideGeography(page,guide.title + ' Офис: ' + city).endsWith(city));
  const link = `<a class="text-link offer-more" href="/newbuilds.html?city=${encodeURIComponent(city)}">ЖК · ${city} в каталоге</a>`;
  assert.ok(!maskGuideGeography(page,link).includes(city));
  assert.ok(maskGuideGeography(page,link.replace(encodeURIComponent(city),'other')).includes(city));
  assert.equal(maskGuideGeography('dist/contacts.html',link),link);
  const other = JSON.stringify([{slug:'other',title:guide.title}]);
  assert.ok(maskGuideGeography('src/data/guides.json',other).includes(city));
});
