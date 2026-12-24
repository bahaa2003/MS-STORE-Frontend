/**
 * Image optimisation profiles, one per kind of upload.
 *
 * maxWidth / maxHeight : the image is scaled down (never up) to fit.
 * quality              : WebP / JPEG encoder quality (0–1).
 * skipBelowBytes       : a WebP already inside the size box and below this
 *                        size is treated as optimised and sent untouched.
 * onlyAboveBytes       : the file is sent untouched unless larger than this
 *                        (used for financial documents).
 * allowWebp            : false keeps the output in JPEG for wide reader support.
 *
 * Every profile keeps the original file whenever the optimised result is not
 * at least MIN_SAVINGS_RATIO smaller.
 */

export const MIN_SAVINGS_RATIO = 0.1;

const MB = 1024 * 1024;

export const IMAGE_PROFILES = Object.freeze({
  // Product images (kept at the edge the platform already used).
  product: Object.freeze({ maxWidth: 960, maxHeight: 960, quality: 0.8, skipBelowBytes: 150 * 1024 }),
  // Category tiles and target-app icons.
  category: Object.freeze({ maxWidth: 800, maxHeight: 800, quality: 0.8, skipBelowBytes: 120 * 1024 }),
  // Profile pictures.
  avatar: Object.freeze({ maxWidth: 512, maxHeight: 512, quality: 0.8, skipBelowBytes: 80 * 1024 }),
  // Theme media: slides, banners, logos and the floating promo image.
  themeMedia: Object.freeze({ maxWidth: 2560, maxHeight: 2560, quality: 0.82, skipBelowBytes: 300 * 1024 }),
  // Payment receipts, transfer screenshots and proofs. Readability first:
  // only very large files are touched, gently, never cropped.
  receipt: Object.freeze({
    maxWidth: 4096,
    maxHeight: 4096,
    quality: 0.92,
    onlyAboveBytes: 8 * MB,
    allowWebp: false,
  }),
});

export const getImageProfile = (name) => IMAGE_PROFILES[name] || null;
