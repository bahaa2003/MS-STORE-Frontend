import test from 'node:test';
import assert from 'node:assert/strict';
import { navYearDigits } from './christmasNav.js';

const xmas = { enabled: true, navYear: true, year: 2027 };

test('reads 20 house 27 from left to right in Arabic (items run right to left)', () => {
  // items[0] is the right-most tab in RTL.
  assert.deepEqual(navYearDigits(xmas, 5, 2, true), ['7', '2', null, '0', '2']);
});

test('reads 20 house 27 from left to right in English', () => {
  assert.deepEqual(navYearDigits(xmas, 5, 2, false), ['2', '0', null, '2', '7']);
});

test('follows the year and stays off when not wanted', () => {
  assert.deepEqual(navYearDigits({ ...xmas, year: 2028 }, 5, 2, false), ['2', '0', null, '2', '8']);
  assert.equal(navYearDigits({ ...xmas, navYear: false }, 5, 2, true), null);
  assert.equal(navYearDigits(null, 5, 2, true), null);
  assert.equal(navYearDigits(xmas, 4, 2, true), null);
  assert.equal(navYearDigits(xmas, 5, 1, true), null);
});
