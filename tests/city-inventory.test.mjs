import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cityInventory } from '../src/catalog-pump.mjs';
import { isAvailableListing, categoryForListing } from '../src/listing-search.mjs';

const items = JSON.parse(fs.readFileSync('src/data/listings.json')).filter(isAvailableListing);
test('city offers precede neighbours and unknown geography without losing any available ID', () => {
  for (const type of ['houses', 'apartments', 'lands', 'commercial']) {
    const expected = items.filter(item => categoryForListing(item) === type);
    const html = fs.readFileSync('dist/' + type + '.html', 'utf8');
    const ids = [...html.matchAll(/data-product-card data-listing-id="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual([...ids].sort(), expected.map(item => item.id).sort(), type);
    const groups = ids.map(id => expected.find(item => item.id === id).location)
      .map(city => city === 'shakhty' ? 0 : city === 'unspecified' ? 2 : 1);
    assert.deepEqual(groups, [...groups].sort(), type);
    if (['houses', 'apartments'].includes(type) && groups.includes(0)) {
      assert.match(html, /href="#offers"/);
      const prices = expected.filter(i => i.location === 'shakhty' && i.price > 0).map(i => i.price);
      for (const price of [Math.min(...prices), Math.max(...prices)].filter(Number.isFinite))
        assert.ok(html.replace(/\s/g,'').includes(String(price)), type);
    }
  }
});
test('freshness only breaks ties within equivalent offers', () => {
  const full = {location:'shakhty',price:1,image:{src:'photo'},address:'street'};
  const rows = [{...full,location:'unspecified'}, {...full,price:null}, full, {...full,location:'other'}, {...full}];
  assert.deepEqual(cityInventory(rows).map(i=>rows.indexOf(i)), [2,4,1,3,0]);
});
