import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTheme, readTheme, saveTheme, THEME_STORAGE_KEY } from './theme.js';

test('theme choice survives a reload and invalid stored values fall back to dark', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(readTheme(storage), 'dark');
  saveTheme(storage, 'light');
  assert.equal(values.get(THEME_STORAGE_KEY), 'light');
  assert.equal(readTheme(storage), 'light');
  values.set(THEME_STORAGE_KEY, 'invalid');
  assert.equal(readTheme(storage), 'dark');
  assert.equal(normalizeTheme(null), 'dark');
});

test('unavailable storage does not break theme selection', () => {
  const storage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(readTheme(storage), 'dark');
  assert.doesNotThrow(() => saveTheme(storage, 'light'));
});
