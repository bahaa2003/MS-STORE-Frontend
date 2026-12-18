import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import apiClient from '../../services/client';
import { useLanguage } from '../../context/LanguageContext';
import useAuthStore from '../../store/useAuthStore';
import BrandMark from '../layout/BrandMark';

export const MAINTENANCE_UPDATED_EVENT = 'ms:maintenance-updated';
const POLL_MS = 15000;

// Full-screen notice for customers while maintenance is ON. Administrators
// (canBypass) and the sign-in routes are never blocked, so the switch can always be turned off.
export default function MaintenanceBoundary({ children }) {
  const { language } = useLanguage();
  const user = useAuthStore((state) => state.user);
  const { pathname } = useLocation();
  const [status, setStatus] = useState({ enabled: false, canBypass: false });

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const next = await apiClient.maintenance?.getStatus?.();
        if (active && next) setStatus({ enabled: next.enabled === true, canBypass: next.canBypass === true });
      } catch { /* keep the last confirmed state until the server is reachable */ }
    };
    const updated = (event) => { if (active && event.detail) setStatus(event.detail); };
    refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    window.addEventListener(MAINTENANCE_UPDATED_EVENT, updated);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener(MAINTENANCE_UPDATED_EVENT, updated);
      window.removeEventListener('online', refresh);
    };
  }, [user]);

  const isAuthRoute = ['/auth', '/login', '/email-verified'].includes(pathname);
  if (!status.enabled || status.canBypass || isAuthRoute) return children;

  const ar = language === 'ar';
  return (
    <main dir={ar ? 'rtl' : 'ltr'} className="fixed inset-0 z-[1000] grid min-h-[100dvh] place-items-center overflow-auto bg-[var(--color-bg)] px-5 py-12 text-[var(--color-text)]">
      <section className="w-full max-w-xl rounded-[2rem] border border-[color:rgb(var(--color-border-rgb)/0.9)] bg-[color:rgb(var(--color-card-rgb)/0.98)] p-8 text-center shadow-[var(--shadow-subtle)] sm:p-12">
        <div className="mx-auto mb-5 flex justify-center"><BrandMark /></div>
        <div className="mx-auto mb-6 grid h-20 w-20 place-items-center rounded-3xl border border-[color:rgb(var(--color-primary-rgb)/0.25)] bg-[color:rgb(var(--color-primary-rgb)/0.1)] text-[var(--color-primary)]">
          <Wrench className="h-10 w-10" />
        </div>
        <h1 className="text-2xl font-black sm:text-3xl">{ar ? 'نعمل على تحسين تجربتك' : 'We are improving your experience'}</h1>
        <p className="mt-4 leading-7 text-[var(--color-text-secondary)]">
          {ar ? 'المتجر تحت الصيانة مؤقتًا، سنعود للعمل قريبًا. شكرًا لصبرك.' : 'The store is temporarily under maintenance. We will be back soon.'}
        </p>
        <Link to="/auth" className="mt-7 inline-flex rounded-xl border border-[color:rgb(var(--color-primary-rgb)/0.4)] px-5 py-2 text-sm font-bold text-[var(--color-primary)]">
          {ar ? 'دخول الإدارة' : 'Admin sign in'}
        </Link>
      </section>
    </main>
  );
}
