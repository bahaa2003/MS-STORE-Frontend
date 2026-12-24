/**
 * Centralised client-side image optimisation for uploads.
 *
 *   const fileToSend = await optimizeImageFile(file, 'product');
 *
 * Always resolves to a File: the optimised one when it is meaningfully
 * smaller, otherwise the original untouched. It never throws, so callers keep
 * their existing upload, preview and error handling unchanged.
 *
 * Work runs in a Web Worker (OffscreenCanvas) when the browser supports it,
 * else on the main thread through a canvas. Re-encoding through a canvas also
 * drops EXIF metadata (GPS, device) while keeping the visible orientation.
 * Animated GIF / WebP / APNG are never touched (detected from the file header).
 */
import { MIN_SAVINGS_RATIO, getImageProfile } from './profiles';
import {
  ANIMATION_SNIFF_BYTES, encodeImage, isAnimatedImageBytes, outputExtension,
} from './encodeImage';

export { IMAGE_PROFILES } from './profiles';

const SUPPORTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
/** Larger files are left to the server: decoding them could exhaust memory. */
const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const LOW_MEMORY_MAX_INPUT_BYTES = 4 * 1024 * 1024;
const WORKER_TIMEOUT_MS = 20000;
const WORKER_IDLE_MS = 30000;

let worker = null;
let workerBroken = false;
let idleTimer = null;
let nextJobId = 1;
const pendingJobs = new Map();

const isLowMemoryDevice = () => {
  const memory = typeof navigator !== 'undefined' ? Number(navigator.deviceMemory) : NaN;
  return Number.isFinite(memory) && memory > 0 && memory < 2;
};

const supportsWorkerPipeline = () => (
  typeof Worker !== 'undefined'
  && typeof OffscreenCanvas !== 'undefined'
  && typeof createImageBitmap === 'function'
  && typeof OffscreenCanvas.prototype.convertToBlob === 'function'
);

const failPendingJobs = () => {
  pendingJobs.forEach(({ resolve, timer }) => {
    clearTimeout(timer);
    resolve(null);
  });
  pendingJobs.clear();
};

const stopWorker = () => {
  clearTimeout(idleTimer);
  idleTimer = null;
  worker?.terminate();
  worker = null;
};

const scheduleIdleStop = () => {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!pendingJobs.size) stopWorker();
  }, WORKER_IDLE_MS);
};

const getWorker = () => {
  if (worker || workerBroken) return worker;
  try {
    worker = new Worker(new URL('./imageOptimizer.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (event) => {
      const job = pendingJobs.get(event.data?.id);
      if (!job) return;
      clearTimeout(job.timer);
      pendingJobs.delete(event.data.id);
      job.resolve(event.data?.ok ? event.data.result : null);
      scheduleIdleStop();
    };
    worker.onerror = () => {
      workerBroken = true;
      failPendingJobs();
      stopWorker();
    };
  } catch {
    workerBroken = true;
    worker = null;
  }
  return worker;
};

const runInWorker = (file, profile) => new Promise((resolve) => {
  const activeWorker = getWorker();
  if (!activeWorker) {
    resolve(undefined);
    return;
  }
  const id = nextJobId++;
  const timer = setTimeout(() => {
    pendingJobs.delete(id);
    resolve(null);
  }, WORKER_TIMEOUT_MS);
  pendingJobs.set(id, { resolve, timer });
  try {
    activeWorker.postMessage({ id, file, profile });
  } catch {
    clearTimeout(timer);
    pendingJobs.delete(id);
    resolve(undefined);
  }
});

const loadImageElement = (file) => new Promise((resolve, reject) => {
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = 'async';
  image.onload = () => resolve({ image, release: () => URL.revokeObjectURL(objectUrl) });
  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    reject(new Error('decode failed'));
  };
  image.src = objectUrl;
});

const runOnMainThread = async (file, profile) => {
  if (typeof document === 'undefined') return null;
  let bitmap = null;
  let loaded = null;
  try {
    let source;
    let width;
    let height;
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      source = bitmap;
      width = bitmap.width;
      height = bitmap.height;
    } else {
      loaded = await loadImageElement(file);
      source = loaded.image;
      width = loaded.image.naturalWidth;
      height = loaded.image.naturalHeight;
    }
    return await encodeImage({
      source,
      sourceWidth: width,
      sourceHeight: height,
      sourceType: file.type,
      profile,
      createCanvas: (canvasWidth, canvasHeight) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;
        return canvas;
      },
      encode: (canvas, type, quality) => new Promise((resolve) => {
        if (typeof canvas.toBlob !== 'function') {
          resolve(null);
          return;
        }
        canvas.toBlob(resolve, type, quality);
      }),
    });
  } catch {
    return null;
  } finally {
    bitmap?.close?.();
    loaded?.release();
  }
};

const renameFile = (name, type) => {
  const base = String(name || '').replace(/\.[^.]+$/, '') || 'image';
  return `${base}.${outputExtension(type)}`;
};

const isAnimatedFile = async (file) => {
  try {
    const head = new Uint8Array(await file.slice(0, ANIMATION_SNIFF_BYTES).arrayBuffer());
    return isAnimatedImageBytes(head);
  } catch {
    return true; // when unsure, never risk flattening an animation
  }
};

/** Decide, without decoding, whether a file is worth processing at all. */
export const shouldSkipOptimization = (file, profile) => {
  if (!profile) return true;
  if (typeof Blob === 'undefined' || !(file instanceof Blob)) return true;
  if (!SUPPORTED_TYPES.has(file.type)) return true; // GIF/SVG/PDF/HEIC: untouched
  if (!file.size || file.size > MAX_INPUT_BYTES) return true;
  if (isLowMemoryDevice() && file.size > LOW_MEMORY_MAX_INPUT_BYTES) return true;
  if (profile.onlyAboveBytes && file.size <= profile.onlyAboveBytes) return true;
  if (file.type === 'image/webp' && profile.skipBelowBytes && file.size <= profile.skipBelowBytes) return true;
  return false;
};

/**
 * Optimise an image for upload using a named profile
 * ('product' | 'category' | 'avatar' | 'themeMedia' | 'receipt').
 *
 * @param {File|Blob} file
 * @param {string} profileName
 * @returns {Promise<File|Blob>}
 */
export const optimizeImageFile = async (file, profileName) => {
  const profile = getImageProfile(profileName);
  if (shouldSkipOptimization(file, profile)) return file;
  // Animated images are sent exactly as selected (motion preserved).
  if (await isAnimatedFile(file)) return file;

  try {
    let result = supportsWorkerPipeline() ? await runInWorker(file, profile) : undefined;
    // undefined = worker unavailable (not a failed encode): use the main thread.
    if (result === undefined) result = await runOnMainThread(file, profile);
    if (!result?.blob) return file;

    const savedEnough = result.blob.size <= file.size * (1 - MIN_SAVINGS_RATIO);
    if (!savedEnough) return file;

    return new File([result.blob], renameFile(file.name, result.type), {
      type: result.type,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
};

export default optimizeImageFile;
