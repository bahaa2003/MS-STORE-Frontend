export const REAUTH_RETURN_KEY = 'auth:reauth-return';
export const consumeReauthReturn = (fallback) => {
  try {
    const value = window.sessionStorage.getItem(REAUTH_RETURN_KEY);
    window.sessionStorage.removeItem(REAUTH_RETURN_KEY);
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback;
    const url = new URL(value, window.location.origin);
    return url.origin === window.location.origin ? `${url.pathname}${url.search}` : fallback;
  } catch { return fallback; }
};
