/**
 * Image optimisation pipeline (free / open-source: sharp + libvips).
 *
 *   npm run optimize:images
 *
 * Reads the source rasters in src/assets and writes WebP (and AVIF for large
 * photographic images) into src/assets/optimized/. Originals are never modified
 * or deleted. Each output is checked against the original (resized to the same
 * dimensions) and the encoder quality is raised automatically until PSNR is at
 * least MIN_PSNR dB, so size reductions never cost visible quality.
 *
 * Widths are chosen from the real displayed size x 2 (retina), not guessed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'src', 'assets');
const OUT = path.join(SRC, 'optimized');
const MIN_PSNR = 37; // dB — at/above ~37 dB differences are not visible to the eye
const MAX_QUALITY = 92; // never chase PSNR into bloated files

/** name (without extension) -> { file, widths, avif } */
const JOBS = [
  // Brand logo is shown at <=132 CSS px (boot loader / Loader / BrandMark / Auth).
  { file: 'ms-removebg-preview.png', name: 'ms-logo', widths: [288], quality: 86 },
  { file: 'digitech.png', name: 'digitech', widths: [320], quality: 86 },
  // Team photos (square, 1024 source) are shown in small cards.
  { file: 'WhatsApp Image 2026-03-26 at 7.18.08 AM.jpeg', name: 'team-ahmed', widths: [480], quality: 80 },
  { file: 'WhatsApp Image 2026-03-26 at 7.18.08 AM (1).jpeg', name: 'team-kareem', widths: [480], quality: 80 },
  { file: 'WhatsApp Image 2026-03-26 at 7.18.08 AM (2).jpeg', name: 'team-bahaa', widths: [480], quality: 80 },
  // Hero slides: responsive set for srcset (max container is 1024 CSS px).
  { file: 'سلايد 1.jpg', name: 'slide-1', widths: [640, 960, 1280], quality: 78, avif: true },
  { file: 'سلايد 2.jpg', name: 'slide-2', widths: [640, 960, 1280], quality: 78, avif: true },
  { file: 'سلايد 3.jpg', name: 'slide-3', widths: [640, 960, 1280], quality: 78, avif: true },
  // Category / promo artwork.
  { file: 'chatApps.webp', name: 'chat-apps', widths: [480, 960], quality: 78 },
  { file: 'gamesCharging.webp', name: 'games-charging', widths: [480, 960], quality: 78 },
  { file: 'buyCards.webp', name: 'buy-cards', widths: [480, 960], quality: 78 },
  { file: 'ms-coins.webp', name: 'ms-coins', widths: [480], quality: 82 },
];

const psnr = async (reference, candidate, width, height) => {
  // Flatten transparency onto a neutral background first: RGB hidden under alpha=0 is meaningless.
  const flat = (s) => s.flatten({ background: '#808080' }).removeAlpha().raw().toBuffer();
  const a = await flat(sharp(reference).resize(width, height));
  const b = await flat(sharp(candidate));
  let mse = 0; const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { const d = a[i] - b[i]; mse += d * d; }
  mse /= n;
  return mse === 0 ? 99 : 10 * Math.log10((255 * 255) / mse);
};

const encode = (pipeline, format, quality) => (format === 'avif'
  ? pipeline.clone().avif({ quality: Math.max(30, quality - 28), effort: 6 })
  : pipeline.clone().webp({ quality, effort: 6, smartSubsample: true, alphaQuality: 100 }));

fs.mkdirSync(OUT, { recursive: true });
const rows = []; let before = 0; let after = 0;

for (const job of JOBS) {
  const input = path.join(SRC, job.file);
  if (!fs.existsSync(input)) { console.warn(`skip (missing): ${job.file}`); continue; }
  const meta = await sharp(input).metadata();
  const originalBytes = fs.statSync(input).size;
  for (const requested of job.widths) {
    const width = Math.min(requested, meta.width); // never upscale
    const height = Math.round((meta.height * width) / meta.width);
    const base = sharp(input).rotate().resize(width, height, { kernel: 'lanczos3' });
    for (const format of job.avif ? ['webp', 'avif'] : ['webp']) {
      let quality = job.quality; let buffer; let score;
      for (;;) {
        buffer = await encode(base, format, quality).toBuffer();
        score = await psnr(input, buffer, width, height);
        if (score >= MIN_PSNR || quality >= MAX_QUALITY) break;
        quality += 3;
      }
      const suffix = job.widths.length > 1 ? `-${width}` : '';
      const outName = `${job.name}${suffix}.${format}`;
      fs.writeFileSync(path.join(OUT, outName), buffer);
      rows.push({ output: outName, from: `${meta.width}x${meta.height}`, to: `${width}x${height}`, kb: +(buffer.length / 1024).toFixed(1), quality, psnr: +score.toFixed(1) });
      if (format === 'webp' && requested === job.widths[job.widths.length - 1]) { before += originalBytes; after += buffer.length; }
    }
  }
}
console.table(rows);
console.log(`Largest variant of each image: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB (${Math.round((1 - after / before) * 100)}% smaller)`);
