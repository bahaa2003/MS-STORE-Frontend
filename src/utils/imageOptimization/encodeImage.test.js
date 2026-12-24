import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeImage, fitWithinBox, hasTransparentPixels, isAnimatedImageBytes, outputExtension,
} from './encodeImage.js';
import { IMAGE_PROFILES, MIN_SAVINGS_RATIO } from './profiles.js';

const fakeCanvasFactory = ({ alphaValue = 255, supported = ['image/webp', 'image/jpeg'] } = {}) => {
  const created = [];
  const createCanvas = (width, height) => {
    const canvas = {
      width,
      height,
      getContext: () => ({
        drawImage: () => {},
        getImageData: (_x, _y, w, h) => {
          const data = new Uint8ClampedArray(w * h * 4).fill(255);
          data[data.length - 1] = alphaValue;
          return { data };
        },
      }),
    };
    created.push(canvas);
    return canvas;
  };
  const encode = async (_canvas, type) => (supported.includes(type) ? new Blob(['x'], { type }) : new Blob(['x'], { type: 'image/png' }));
  return { createCanvas, encode, created };
};

test('fitWithinBox scales down and keeps the aspect ratio', () => {
  assert.deepEqual(fitWithinBox(4000, 2000, 960, 960), { width: 960, height: 480, scaled: true });
  assert.deepEqual(fitWithinBox(500, 1000, 960, 960), { width: 480, height: 960, scaled: true });
});

test('fitWithinBox never upscales', () => {
  assert.deepEqual(fitWithinBox(300, 200, 960, 960), { width: 300, height: 200, scaled: false });
});

test('hasTransparentPixels finds alpha and treats unreadable pixels as transparent', () => {
  const opaque = { getImageData: () => ({ data: new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]) }) };
  const clear = { getImageData: () => ({ data: new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 10]) }) };
  const broken = { getImageData: () => { throw new Error('tainted'); } };
  assert.equal(hasTransparentPixels(opaque, 2, 1), false);
  assert.equal(hasTransparentPixels(clear, 2, 1), true);
  assert.equal(hasTransparentPixels(broken, 2, 1), true);
});

test('opaque images encode to WebP within the profile box', async () => {
  const fake = fakeCanvasFactory();
  const result = await encodeImage({
    source: {}, sourceWidth: 3000, sourceHeight: 1500, sourceType: 'image/jpeg',
    profile: IMAGE_PROFILES.product, ...fake,
  });
  assert.equal(result.type, 'image/webp');
  assert.equal(result.width, 960);
  assert.equal(result.height, 480);
});

test('opaque images fall back to JPEG when WebP encoding is unsupported', async () => {
  const fake = fakeCanvasFactory({ supported: ['image/jpeg'] });
  const result = await encodeImage({
    source: {}, sourceWidth: 800, sourceHeight: 800, sourceType: 'image/png',
    profile: IMAGE_PROFILES.product, ...fake,
  });
  assert.equal(result.type, 'image/jpeg');
});

test('transparent images are never flattened to JPEG', async () => {
  const fake = fakeCanvasFactory({ alphaValue: 0, supported: ['image/jpeg'] });
  const result = await encodeImage({
    source: {}, sourceWidth: 800, sourceHeight: 800, sourceType: 'image/png',
    profile: IMAGE_PROFILES.product, ...fake,
  });
  assert.equal(result, null);

  const webpFake = fakeCanvasFactory({ alphaValue: 0 });
  const webpResult = await encodeImage({
    source: {}, sourceWidth: 800, sourceHeight: 800, sourceType: 'image/png',
    profile: IMAGE_PROFILES.product, ...webpFake,
  });
  assert.equal(webpResult.type, 'image/webp');
});

test('receipts use a gentle JPEG-only profile that only touches very large files', async () => {
  const receipt = IMAGE_PROFILES.receipt;
  assert.equal(receipt.allowWebp, false);
  assert.ok(receipt.quality >= 0.9);
  assert.ok(receipt.onlyAboveBytes >= 8 * 1024 * 1024);
  assert.ok(receipt.maxWidth >= 4096 && receipt.maxHeight >= 4096);

  const fake = fakeCanvasFactory();
  const result = await encodeImage({
    source: {}, sourceWidth: 6000, sourceHeight: 8000, sourceType: 'image/jpeg', profile: receipt, ...fake,
  });
  assert.equal(result.type, 'image/jpeg');
  assert.equal(result.height, 4096);
  assert.equal(result.width, 3072);
});

test('output extension and minimum savings', () => {
  assert.equal(outputExtension('image/webp'), 'webp');
  assert.equal(outputExtension('image/jpeg'), 'jpg');
  assert.ok(MIN_SAVINGS_RATIO > 0 && MIN_SAVINGS_RATIO < 0.5);
});

const ascii = (text) => [...text].map((c) => c.charCodeAt(0));

test('animation detection: GIF, animated WebP and APNG are protected; static ones are not', () => {
  const gif = new Uint8Array([...ascii('GIF89a'), 1, 0, 1, 0, 0, 0, 0, 0]);
  const animWebp = new Uint8Array([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP'), ...ascii('VP8X'), 10, 0, 0, 0, 0x12, 0, 0, 0]);
  const staticWebp = new Uint8Array([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP'), ...ascii('VP8X'), 10, 0, 0, 0, 0x10, 0, 0, 0]);
  const lossyWebp = new Uint8Array([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP'), ...ascii('VP8 '), 10, 0, 0, 0, 0, 0, 0, 0]);
  const png = [0x89, ...ascii('PNG'), 0x0d, 0x0a, 0x1a, 0x0a];
  const crc = [0, 0, 0, 0];
  const pngChunk = (type, data = []) => [
    (data.length >>> 24) & 0xff, (data.length >>> 16) & 0xff, (data.length >>> 8) & 0xff, data.length & 0xff,
    ...ascii(type), ...data, ...crc,
  ];
  const ihdr = pngChunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
  const actl = pngChunk('acTL', [0, 0, 0, 2, 0, 0, 0, 0]);
  const idat = pngChunk('IDAT', [1, 2, 3]);
  const apng = new Uint8Array([...png, ...ihdr, ...actl, ...idat]);
  const staticPng = new Uint8Array([...png, ...ihdr, ...idat]);
  // A 3 KB text chunk (like a colour profile) before acTL is still seen through.
  const apngAfterText = new Uint8Array([...png, ...ihdr, ...pngChunk('tEXt', new Array(3000).fill(65)), ...actl, ...idat]);
  // "IDAT" bytes inside another chunk's data are not mistaken for the image data.
  const apngWithIdatText = new Uint8Array([...png, ...ihdr, ...pngChunk('tEXt', ascii('IDAT')), ...actl, ...idat]);
  // Header chunks longer than the bytes read: treated as possibly animated.
  const truncatedPng = new Uint8Array([...png, ...ihdr, ...pngChunk('iCCP', new Array(200).fill(0))]).subarray(0, 120);
  assert.equal(isAnimatedImageBytes(gif), true);
  assert.equal(isAnimatedImageBytes(animWebp), true);
  assert.equal(isAnimatedImageBytes(apng), true);
  assert.equal(isAnimatedImageBytes(staticWebp), false);
  assert.equal(isAnimatedImageBytes(lossyWebp), false);
  assert.equal(isAnimatedImageBytes(staticPng), false);
  assert.equal(isAnimatedImageBytes(apngAfterText), true);
  assert.equal(isAnimatedImageBytes(apngWithIdatText), true);
  assert.equal(isAnimatedImageBytes(truncatedPng), true);
  assert.equal(isAnimatedImageBytes(new Uint8Array(4)), false);
});
