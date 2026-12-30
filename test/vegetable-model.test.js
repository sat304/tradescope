import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareLastYear, recentTrend } from '../public/vegetable-model.js';

const data = JSON.parse(readFileSync(new URL('../public/vegetable-data.json', import.meta.url), 'utf8'));

test('the chart uses the last 13 weeks and compares with the published price four weeks earlier', () => {
  const snapshot = data.weeks.filter(({ date }) => date <= '2026-12-14');
  const trend = recentTrend(snapshot, data.items.indexOf('たまねぎ'));
  assert.ok(trend.points.every(({ date }) => date >= '2026-09-14'));
  assert.deepEqual(trend.latest, { date: '2026-12-14', price: 284 });
  assert.equal(trend.previous.date, '2026-11-16');
  assert.ok(trend.previous.price > trend.latest.price);
});

test('last-year comparison uses the nearest published week in the previous year', () => {
  const snapshot = data.weeks.filter(({ date }) => date <= '2026-12-14');
  const comparison = compareLastYear(snapshot, data.items.indexOf('たまねぎ'));
  assert.deepEqual(comparison, {
    current: { date: '2026-12-14', price: 284 },
    previous: { date: '2025-12-15', price: 526 },
  });
});

test('last-year comparison does not substitute a stale current price or a week outside the search window', () => {
  const weeks = [
    { date: '2024-02-26', prices: [350] },
    { date: '2025-03-24', prices: [313] },
    { date: '2026-03-23', prices: [335] },
    { date: '2026-03-30', prices: [null] },
    { date: '2026-04-06', prices: [349] },
  ];
  assert.deepEqual(compareLastYear(weeks.slice(0, -1), 0), {
    current: { date: '2026-03-30', price: null },
  });
  assert.equal(compareLastYear(weeks, 0).previous, undefined);
});

test('missing prices stay missing and only nearby published weeks are eligible for comparison', () => {
  const weeks = [
    { date: '2026-10-19', prices: [70] },
    { date: '2026-11-09', prices: [null] },
    { date: '2026-11-16', prices: [130] },
    { date: '2026-12-07', prices: [100] },
    { date: '2026-12-14', prices: [null] },
  ];
  const trend = recentTrend(weeks, 0);
  assert.deepEqual(trend.points.at(-1), { date: '2026-12-14', price: null });
  assert.deepEqual(trend.latest, { date: '2026-12-07', price: 100 });
  assert.deepEqual(trend.previous, { date: '2026-11-16', price: 130 });

  const sparse = recentTrend([weeks[0], weeks[3], weeks[4]], 0);
  assert.equal(sparse.previous, undefined);
  const missing = recentTrend([weeks[1], weeks[4]], 0);
  assert.equal(missing.latest, undefined);
});
