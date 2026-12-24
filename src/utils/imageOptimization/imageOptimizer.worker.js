/* Off-main-thread image optimisation (OffscreenCanvas + createImageBitmap). */
import { encodeImage } from './encodeImage';

self.onmessage = async (event) => {
  const { id, file, profile } = event.data || {};
  let bitmap = null;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const result = await encodeImage({
      source: bitmap,
      sourceWidth: bitmap.width,
      sourceHeight: bitmap.height,
      sourceType: file.type,
      profile,
      createCanvas: (width, height) => new OffscreenCanvas(width, height),
      encode: (canvas, type, quality) => canvas.convertToBlob({ type, quality }).catch(() => null),
    });
    self.postMessage({
      id,
      ok: Boolean(result),
      result,
      sourceWidth: bitmap.width,
      sourceHeight: bitmap.height,
    });
  } catch {
    self.postMessage({ id, ok: false });
  } finally {
    bitmap?.close?.();
  }
};
