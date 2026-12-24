import { create } from 'zustand';
import apiClient from '../services/client';

const TTL_MS = 5 * 60 * 1000;
export const SEASONAL_OFF = Object.freeze({ christmas: Object.freeze({ enabled: false }) });

const applyToDocument = (value) => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (value?.christmas?.enabled) root.dataset.season = 'christmas';
  else delete root.dataset.season;
};

const normalize = (value) => (value?.christmas?.enabled ? { christmas: { ...value.christmas } } : SEASONAL_OFF);

/**
 * Seasonal decorations (Christmas). Public, the same for every visitor;
 * loaded once and refreshed every few minutes at most.
 */
const useSeasonalStore = create((set, get) => ({
  seasonal: SEASONAL_OFF,
  loadedAt: 0,
  pending: null,
  load: async ({ force = false } = {}) => {
    const { loadedAt, pending } = get();
    if (!force && loadedAt && Date.now() - loadedAt < TTL_MS) return get().seasonal;
    if (pending) return pending;
    const request = (async () => {
      try {
        const next = normalize(await apiClient.platformTheme.getSeasonal());
        set({ seasonal: next, loadedAt: Date.now(), pending: null });
        applyToDocument(next);
        return next;
      } catch {
        set({ pending: null, loadedAt: Date.now() });
        return get().seasonal;
      }
    })();
    set({ pending: request });
    return request;
  },
  /** Apply what the administrator just saved, without waiting for caches. */
  setFromAdmin: (value) => {
    const next = normalize(value);
    set({ seasonal: next, loadedAt: Date.now() });
    applyToDocument(next);
  },
}));

export default useSeasonalStore;
