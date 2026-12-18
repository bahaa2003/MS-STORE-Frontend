import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { normalizeTheme, readTheme, saveTheme, THEME_STORAGE_KEY } from '../utils/theme';
import apiClient from '../services/client';
import { applyPublishedPlatformTheme } from '../theme/platformTheme';

const isLiveApi = (import.meta.env.VITE_DATA_PROVIDER || 'real').toLowerCase() === 'real';

const ThemeContext = createContext();

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider = ({ children }) => {
  const [theme, setTheme] = useState(() => {
    try { return readTheme(window.localStorage); } catch { return 'dark'; }
  });

  const isDark = theme === 'dark';
  const [publishedPlatformTheme, setPublishedPlatformTheme] = useState(null);

  useEffect(() => {
    if (!isLiveApi) return undefined;
    let active = true;
    const load = async () => {
      try {
        const response = await apiClient.platformTheme.getPublished();
        if (active) setPublishedPlatformTheme(response?.published || null);
      } catch {
        if (active) setPublishedPlatformTheme(null);
      }
    };
    const refresh = (event) => {
      if (event && Object.hasOwn(event, 'detail') && event.detail) setPublishedPlatformTheme(event.detail);
      void load();
    };
    void load();
    window.addEventListener('platform-theme-published', refresh);
    return () => { active = false; window.removeEventListener('platform-theme-published', refresh); };
  }, []);

  useEffect(() => {
    applyPublishedPlatformTheme(publishedPlatformTheme, theme);
  }, [publishedPlatformTheme, theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.dataset.theme = theme;
    try { saveTheme(window.localStorage, theme); } catch { /* Storage can be disabled. */ }
  }, [isDark, theme]);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === THEME_STORAGE_KEY) setTheme(normalizeTheme(event.newValue));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleTheme = () => setTheme((currentTheme) => (currentTheme === 'dark' ? 'light' : 'dark'));

  const value = useMemo(
    () => ({
      theme,
      isDark,
      toggleTheme,
      setTheme,
      publishedPlatformTheme
    }),
    [theme, isDark, publishedPlatformTheme]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};
