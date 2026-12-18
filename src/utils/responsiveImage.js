/**
 * Responsive candidates for images the backend optimised on upload.
 *
 * The backend writes `<name>-o.webp` plus `<name>-o-480.webp` / `<name>-o-800.webp` for
 * products, categories, payments and target-apps. Only files carrying the `-o` marker are
 * given a srcset; older uploads (no marker) return undefined and are served exactly as before.
 */
const OPTIMIZED_UPLOAD = /^(.*\/uploads\/(products|categories|payments|target-apps)\/[\w.-]+-o)\.webp$/;
const MAIN_WIDTH = { products: 1600, categories: 1600, payments: 1200, 'target-apps': 1200 };

/**
 * @param {string|null|undefined} url - a resolved image URL
 * @returns {string|undefined} srcset string, or undefined when no variants exist
 */
export const getResponsiveSrcSet = (url) => {
  const match = OPTIMIZED_UPLOAD.exec(String(url || '').trim());
  if (!match) return undefined;
  const [, base, category] = match;
  return `${base}-480.webp 480w, ${base}-800.webp 800w, ${base}.webp ${MAIN_WIDTH[category]}w`;
};

export default getResponsiveSrcSet;
