import test from 'node:test';
import assert from 'node:assert/strict';
import { getResponsiveSrcSet } from './responsiveImage.js';

test('optimised catalogue uploads get 480/800/full candidates', () => {
  assert.equal(
    getResponsiveSrcSet('https://ms-stor.com/uploads/products/1700000000000-abcdef0123456789-o.webp'),
    'https://ms-stor.com/uploads/products/1700000000000-abcdef0123456789-o-480.webp 480w, '
      + 'https://ms-stor.com/uploads/products/1700000000000-abcdef0123456789-o-800.webp 800w, '
      + 'https://ms-stor.com/uploads/products/1700000000000-abcdef0123456789-o.webp 1600w'
  );
  assert.match(getResponsiveSrcSet('/uploads/payments/1-aa-o.webp'), /1200w$/);
});

test('legacy uploads without the -o marker are never given a srcset (their variants do not exist)', () => {
  for (const url of [
    'https://ms-stor.com/uploads/products/1700000000000-abcdef0123456789.webp',
    'https://ms-stor.com/uploads/products/1700000000000-abcdef0123456789.jpg',
    'https://ms-stor.com/uploads/products/photo-o.png',
  ]) assert.equal(getResponsiveSrcSet(url), undefined);
});

test('private and personal uploads never get a srcset', () => {
  for (const url of [
    'https://ms-stor.com/uploads/deposits/1-aa-o.webp',
    'https://ms-stor.com/uploads/targets/1-aa-o.webp',
    'https://ms-stor.com/uploads/avatars/1-aa-o.webp',
  ]) assert.equal(getResponsiveSrcSet(url), undefined);
});

test('empty, external and data URLs are ignored', () => {
  for (const url of [undefined, null, '', 'data:image/webp;base64,AAAA', 'https://cdn.example.com/x-o.webp']) assert.equal(getResponsiveSrcSet(url), undefined);
});
