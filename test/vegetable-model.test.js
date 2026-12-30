import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparePrice } from '../public/vegetable-model.js';

test('the practice shelf tag uses the published carrot price at the same weight', () => {
  const data = JSON.parse(readFileSync(new URL('../public/vegetable-data.json', import.meta.url), 'utf8'));
  const index = data.items.indexOf('にんじん');
  const week = data.weeks.find(({ date }) => date === '2026-12-14');
  assert.deepEqual(
    comparePrice({ pricePerKg: week.prices[index], normalRatio: week.normal[index], grams: 400, shelfPrice: 198 }),
    { average: 190, usual: 174, difference: 8, direction: 'similar' },
  );
});

test('the similar range includes both five-percent boundaries', () => {
  const check = (shelfPrice) => comparePrice({ pricePerKg: 400, normalRatio: null, grams: 500, shelfPrice });
  assert.equal(check(189).direction, 'lower');
  assert.equal(check(190).direction, 'similar');
  assert.equal(check(210).direction, 'similar');
  assert.equal(check(211).direction, 'higher');
  assert.equal(check(211).usual, null);
});
