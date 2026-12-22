import test from 'node:test';
import assert from 'node:assert/strict';
import { quickKeys, scenarioKeys } from '../src/catalog-pump.mjs';

test('Renovation needed is not a finished renovation or a move-in-ready offer', () => {
  for (const description of ['Требуется ремонт.', 'Требуется косметический ремонт.', 'Дом под ремонт', 'Нужен капитальный ремонт']) {
    const item = { type: 'house-secondary', description };
    assert(!quickKeys(item).includes('renovated'));
    assert(!scenarioKeys(item).includes('ready'));
  }
  assert(quickKeys({ type: 'apartment-secondary', features: ['Евроремонт'] }).includes('renovated'));
});

test('Brick filter requires evidence about the dwelling itself', () => {
  const type = 'house-secondary';
  for (const item of [
    { type: 'land', description: 'Кирпичные душ и туалет' },
    { type, description: 'На участке кирпичная кухня' },
    { type, material: 'Камень, облицовка кирпичом' }
  ]) assert(!quickKeys(item).includes('brick'));
  assert(quickKeys({ type, material: 'Кирпич' }).includes('brick'));
  assert(quickKeys({ type: 'apartment-secondary', features: ['Кирпичный дом 2013 года'] }).includes('brick'));
});
