import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, CircleAlert, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from './Button';
import { useLanguage } from '../../context/LanguageContext';

const ToastContext = createContext();
const TOAST_DURATION = 4600;
const MAX_VISIBLE_TOASTS = 3;

const toastMeta = {
  success: { title: 'تمت العملية بنجاح', Icon: CheckCircle2, accent: 'bg-[var(--color-success)]', card: 'border-[color:rgb(var(--color-success-rgb)/0.3)] bg-[linear-gradient(135deg,rgb(var(--color-success-rgb)/0.17),rgb(var(--color-card-rgb)/0.96)_58%)] text-[var(--color-success)]' },
  error: { title: 'تعذر إتمام العملية', Icon: CircleAlert, accent: 'bg-[var(--color-error)]', card: 'border-[color:rgb(var(--color-error-rgb)/0.32)] bg-[linear-gradient(135deg,rgb(var(--color-error-rgb)/0.16),rgb(var(--color-card-rgb)/0.96)_58%)] text-[var(--color-error)]' },
  warning: { title: 'تنبيه', Icon: TriangleAlert, accent: 'bg-[var(--color-warning)]', card: 'border-[color:rgb(var(--color-warning-rgb)/0.32)] bg-[linear-gradient(135deg,rgb(var(--color-warning-rgb)/0.17),rgb(var(--color-card-rgb)/0.96)_58%)] text-[var(--color-warning)]' },
  info: { title: 'معلومة', Icon: Info, accent: 'bg-[var(--color-primary)]', card: 'border-[color:rgb(var(--color-primary-rgb)/0.28)] bg-[linear-gradient(135deg,rgb(var(--color-primary-rgb)/0.14),rgb(var(--color-card-rgb)/0.96)_58%)] text-[var(--color-primary)]' },
};

export const useToast = () => useContext(ToastContext);

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const { dir, language } = useLanguage();
  const nextToastId = useRef(0);
  const timers = useRef(new Map());
  const isArabic = language === 'ar' || dir === 'rtl';

  const removeToast = useCallback((id) => {
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const scheduleRemoval = useCallback((id) => {
    const existingTimer = timers.current.get(id);
    if (existingTimer) window.clearTimeout(existingTimer);
    timers.current.set(id, window.setTimeout(() => removeToast(id), TOAST_DURATION));
  }, [removeToast]);

  const addToast = useCallback((message, type = 'info') => {
    const normalizedMessage = String(message || '').replace(/\s+/g, ' ').trim();
    if (!normalizedMessage) return;

    const normalizedType = toastMeta[type] ? type : 'info';
    const dedupeKey = `${normalizedType}:${normalizedMessage.toLocaleLowerCase()}`;
    let toastId = '';
    setToasts((prev) => {
      const duplicate = prev.find((toast) => toast.dedupeKey === dedupeKey);
      if (duplicate) {
        toastId = duplicate.id;
        return prev.map((toast) => toast.id === toastId ? { ...toast, count: toast.count + 1, refreshedAt: Date.now() } : toast);
      }
      toastId = `${Date.now()}-${++nextToastId.current}`;
      return [...prev, { id: toastId, dedupeKey, message: normalizedMessage, type: normalizedType, count: 1, refreshedAt: Date.now() }].slice(-MAX_VISIBLE_TOASTS);
    });
    window.setTimeout(() => { if (toastId) scheduleRemoval(toastId); }, 0);
  }, [scheduleRemoval]);

  useEffect(() => () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current.clear();
  }, []);

  const contextValue = useMemo(() => ({ addToast, removeToast }), [addToast, removeToast]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <section className={cn('pointer-events-none fixed z-[260] flex w-[min(25rem,calc(100vw-1.5rem))] flex-col gap-2.5 bottom-[calc(5.15rem+env(safe-area-inset-bottom))] sm:bottom-4', dir === 'rtl' ? 'left-3 sm:left-4' : 'right-3 sm:right-4')} aria-live="polite" aria-relevant="additions text">
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const meta = toastMeta[toast.type];
            const Icon = meta.Icon;
            const title = isArabic ? meta.title : ({ success: 'Success', error: 'Something went wrong', warning: 'Attention', info: 'Information' }[toast.type]);
            return (
              <motion.article key={toast.id} layout initial={{ opacity: 0, x: dir === 'rtl' ? -36 : 36, y: 8, scale: 0.96 }} animate={{ opacity: 1, x: 0, y: 0, scale: 1 }} exit={{ opacity: 0, x: dir === 'rtl' ? -28 : 28, scale: 0.96 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }} className={cn('pointer-events-auto relative overflow-hidden rounded-2xl border p-3.5 shadow-[0_16px_38px_-22px_rgb(0_0_0/0.55)] backdrop-blur-xl', meta.card)} role={toast.type === 'error' ? 'alert' : 'status'}>
                <div className="flex items-start gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/12 shadow-[inset_0_1px_rgb(255_255_255/0.22)]"><Icon className="h-5 w-5" strokeWidth={2.35} /></span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex items-center gap-2"><p className="text-sm font-extrabold leading-none text-[var(--color-text)]">{title}</p>{toast.count > 1 ? <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-black text-[var(--color-text-secondary)]">×{toast.count}</span> : null}</div>
                    <p className="mt-1.5 text-xs font-medium leading-5 text-[var(--color-text-secondary)]">{toast.message}</p>
                  </div>
                  <button type="button" onClick={() => removeToast(toast.id)} className="-mt-0.5 -me-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[var(--color-text-secondary)] transition hover:bg-black/8 hover:text-[var(--color-text)]" aria-label={isArabic ? 'إغلاق الإشعار' : 'Dismiss notification'}><X className="h-4 w-4" /></button>
                </div>
                <motion.span key={toast.refreshedAt} initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: TOAST_DURATION / 1000, ease: 'linear' }} className={cn('absolute inset-x-0 bottom-0 h-0.5 origin-right opacity-90', meta.accent)} />
              </motion.article>
            );
          })}
        </AnimatePresence>
      </section>
    </ToastContext.Provider>
  );
};
