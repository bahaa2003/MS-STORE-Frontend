export const THEME_STORAGE_KEY = 'ms-store-theme';

export const normalizeTheme = (value) => value === 'light' ? 'light' : 'dark';

export const readTheme = (storage) => {
  try { return normalizeTheme(storage?.getItem(THEME_STORAGE_KEY)); }
  catch { return 'dark'; }
};

export const saveTheme = (storage, theme) => {
  try { storage?.setItem(THEME_STORAGE_KEY, normalizeTheme(theme)); }
  catch { /* The theme remains usable when browser storage is unavailable. */ }
};
