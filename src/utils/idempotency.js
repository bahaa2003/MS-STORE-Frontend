/**
 * Idempotency keys for financial mutations.
 *
 * The backend requires an `Idempotency-Key` header on admin wallet
 * add/deduct/set and treats the same key with a different payload as a conflict.
 * A logical operation (same kind + target + amount) keeps one key until it
 * reaches a definitive outcome, so a retry after a timeout or network failure
 * replays the original request instead of creating a second adjustment.
 */

const pending = new Map();
const running = new Map();
const coordinating = new Map();
const STORAGE_KEY = 'financial:pending-operations:v1';
const sharedStorage = () => window.localStorage || window.sessionStorage;
const readPending = () => {
  if (typeof window === 'undefined') return {};
  try { return JSON.parse(sharedStorage().getItem(STORAGE_KEY) || '{}'); }
  catch { throw new Error('Unable to restore pending financial operations.'); }
};
const persist = () => {
  if (typeof window === 'undefined') return;
  try { sharedStorage().setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(pending))); }
  catch { throw new Error('Unable to preserve the financial request key; retry safely after restoring browser storage.'); }
};

const randomKey = () => {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  if (cryptoApi?.getRandomValues) {
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Secure random generator unavailable; refusing to create an idempotency key.');
};

export const operationFingerprint = (parts) => JSON.stringify(parts.map((part) => String(part ?? '')));

/** Return the key for this logical operation, creating it on first use. */
export const acquireIdempotencyKey = (parts) => {
  const fingerprint = operationFingerprint(parts);
  const restored = readPending();
  if (typeof window !== 'undefined') { pending.clear(); for (const [name, entry] of Object.entries(restored)) pending.set(name, entry); }
  if (!pending.has(fingerprint)) {
    const stored = readPending()[fingerprint];
    if (stored && (typeof stored.key !== 'string' || !/^[a-zA-Z0-9-]{16,128}$/.test(stored.key))) throw new Error('Invalid pending financial operation.');
    pending.set(fingerprint, stored || { key: randomKey(), uncertain: false });
    // Merge other pending operations from this tab before persisting.
    for (const [name, entry] of Object.entries(readPending())) if (!pending.has(name)) pending.set(name, entry);
    persist();
  }
  return pending.get(fingerprint).key;
};

/**
 * Release the key once the outcome is definitive: success, or a 4xx other
 * than 408/429. Ambiguous failures (network, timeout, 5xx including the 503
 * emergency freeze) keep the key so the retry is deduplicated server-side.
 */
export const isDefinitiveOutcome = (error) => {
  if (!error) return true;
  const status = Number(error?.status || error?.response?.status || 0);
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
};

export const settleIdempotencyKey = (parts, error = null) => {
  const fingerprint = operationFingerprint(parts);
  if (typeof window !== 'undefined') { pending.clear(); for (const [name, entry] of Object.entries(readPending())) pending.set(name, entry); }
  const record = pending.get(fingerprint);
  if (!error || (isDefinitiveOutcome(error) && !record?.uncertain)) pending.delete(fingerprint);
  else if (record) record.uncertain = true;
  persist();
};

/** Run `fn(key)` with a stable key for the logical operation. */
const runWithIdempotencyKey = (parts, fn) => {
  const fingerprint = operationFingerprint(parts);
  if (running.has(fingerprint)) return running.get(fingerprint);
  const key = acquireIdempotencyKey(parts);
  const promise = Promise.resolve().then(() => fn(key)).then((result) => {
    settleIdempotencyKey(parts); return result;
  }, (error) => { settleIdempotencyKey(parts, error); throw error; }).finally(() => running.delete(fingerprint));
  running.set(fingerprint, promise);
  return promise;
};

// A browser lock covers read/request/settlement across tabs. Sequential,
// successfully settled payments (even identical amounts) receive fresh keys.
export const withIdempotencyKey = (parts, fn) => {
  const fingerprint = operationFingerprint(parts);
  if (coordinating.has(fingerprint)) return coordinating.get(fingerprint);
  const lock = typeof window !== 'undefined' ? globalThis.navigator?.locks : null;
  if (typeof window !== 'undefined' && !lock) throw new Error('This browser cannot coordinate financial operations across tabs. Use a browser with Web Locks.');
  if (!lock) return runWithIdempotencyKey(parts, fn);
  const promise = lock.request('financial:operations', () => runWithIdempotencyKey(parts, fn)).finally(() => coordinating.delete(fingerprint));
  coordinating.set(fingerprint, promise);
  return promise;
};

export const __resetIdempotencyKeysForTests = (clearStorage = true) => {
  pending.clear(); running.clear(); coordinating.clear();
  if (clearStorage && typeof window !== 'undefined') sharedStorage().removeItem(STORAGE_KEY);
};
