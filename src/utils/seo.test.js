import test from 'node:test';
import assert from 'node:assert/strict';
import { getPageSeo, pageMeta, resolveSiteOrigin, SITE_NAME } from './seo.js';

test('home page is indexable with MS STORE structured data', () => {
  const seo = getPageSeo({ pathname: '/', language: 'ar', origin: 'https://ms-stor.com' });
  assert.equal(SITE_NAME, 'MS STORE');
  assert.match(seo.title, /^MS STORE/);
  assert.match(seo.robots, /^index/);
  assert.equal(seo.jsonLd['@graph'][0].url, 'https://ms-stor.com/');
});

test('private and unknown routes are never indexed and have no canonical URL', () => {
  for (const pathname of ['/wallet', '/admin/users', '/account', '/orders/123']) {
    const seo = getPageSeo({ pathname, language: 'en', origin: 'https://ms-stor.com' });
    assert.match(seo.robots, /^noindex/);
    assert.equal(seo.canonicalUrl, '');
    assert.equal(seo.jsonLd, null);
  }
});

test('catalog canonicalises to the home page; unsafe origins are ignored', () => {
  assert.equal(getPageSeo({ pathname: '/catalog', origin: 'https://ms-stor.com' }).canonicalUrl, 'https://ms-stor.com/');
  assert.equal(resolveSiteOrigin('javascript:alert(1)', 'https://user:pw@evil.test'), 'https://ms-stor.com');
  assert.ok(pageMeta(getPageSeo({ pathname: '/about-us', origin: 'https://ms-stor.com' })).length > 10);
});
