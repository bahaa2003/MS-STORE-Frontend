/**
 * Shared, environment-neutral image encoding steps. Used by the Web Worker
 * (OffscreenCanvas) and by the main-thread fallback (HTMLCanvasElement).
 */

/** Scale (width, height) down to fit the profile box. Never upscales. */
export const fitWithinBox = (width, height, maxWidth, maxHeight) => {
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));
  const scale = Math.min(1, maxWidth / safeWidth, maxHeight / safeHeight);
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
    scaled: scale < 1,
  };
};

/** True when any pixel is not fully opaque. Samples every pixel, exits early. */
export const hasTransparentPixels = (context, width, height) => {
  try {
    const { data } = context.getImageData(0, 0, width, height);
    for (let index = 3; index < data.length; index += 4) {
      if (data[index] < 255) return true;
    }
    return false;
  } catch {
    // Unreadable pixels: assume transparency so it is never flattened.
    return true;
  }
};

export const outputExtension = (type) => (type === 'image/webp' ? 'webp' : 'jpg');

/**
 * Draw `source` onto a canvas from `createCanvas`, then encode it.
 * Returns { blob, type, width, height } or null when no safe output exists.
 *
 * @param {object} options
 * @param {CanvasImageSource} options.source
 * @param {number} options.sourceWidth
 * @param {number} options.sourceHeight
 * @param {string} options.sourceType
 * @param {object} options.profile
 * @param {(w: number, h: number) => any} options.createCanvas
 * @param {(canvas: any, type: string, quality: number) => Promise<Blob|null>} options.encode
 */
export const encodeImage = async ({
  source,
  sourceWidth,
  sourceHeight,
  sourceType,
  profile,
  createCanvas,
  encode,
}) => {
  const target = fitWithinBox(sourceWidth, sourceHeight, profile.maxWidth, profile.maxHeight);
  const canvas = createCanvas(target.width, target.height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, target.width, target.height);

  const mayHaveAlpha = sourceType === 'image/png' || sourceType === 'image/webp';
  const transparent = mayHaveAlpha && hasTransparentPixels(context, target.width, target.height);

  const attempts = [];
  if (profile.allowWebp !== false) attempts.push('image/webp');
  // JPEG cannot hold transparency: only offered for opaque images.
  if (!transparent) attempts.push('image/jpeg');

  for (const type of attempts) {
    // eslint-disable-next-line no-await-in-loop
    const blob = await encode(canvas, type, profile.quality);
    if (blob && blob.type === type && blob.size > 0) {
      return { blob, type, width: target.width, height: target.height, scaled: target.scaled };
    }
  }
  return null;
};

/**
 * Bytes read to detect animation (WebP VP8X flag / APNG acTL / GIF). PNG
 * colour profiles and text chunks can sit before acTL, so read generously.
 */
export const ANIMATION_SNIFF_BYTES = 64 * 1024;

const asciiAt = (bytes, offset, text) => {
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
};

/**
 * True for images that are (or may be) animated and must never be re-encoded,
 * because a canvas keeps only the first frame:
 *  - GIF          : always (not an optimisable input anyway)
 *  - WebP (VP8X)  : animation flag 0x02
 *  - PNG (APNG)   : an acTL chunk before the image data
 */
export const isAnimatedImageBytes = (bytes) => {
  if (!bytes || bytes.length < 12) return false;
  if (asciiAt(bytes, 0, 'GIF8')) return true;
  if (asciiAt(bytes, 0, 'RIFF') && asciiAt(bytes, 8, 'WEBP')) {
    return bytes.length >= 21 && asciiAt(bytes, 12, 'VP8X') && (bytes[20] & 0x02) === 0x02;
  }
  if (bytes[0] === 0x89 && asciiAt(bytes, 1, 'PNG')) {
    // Walk the chunk headers: an APNG has acTL before its first IDAT.
    let offset = 8;
    while (offset + 8 <= bytes.length) {
      if (asciiAt(bytes, offset + 4, 'acTL')) return true;
      if (asciiAt(bytes, offset + 4, 'IDAT') || asciiAt(bytes, offset + 4, 'IEND')) return false;
      const length = (bytes[offset] * 0x1000000) + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3];
      offset += 12 + length;
    }
    return true; // image data not reached within the sniffed bytes: do not risk flattening it
  }
  return false;
};
