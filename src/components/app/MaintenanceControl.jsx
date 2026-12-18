import React, { useEffect, useState } from 'react';
import { ShieldCheck, Wrench } from 'lucide-react';
import apiClient from '../../services/client';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../ui/Toast';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { MAINTENANCE_UPDATED_EVENT } from './MaintenanceBoundary';

// Admin dashboard switch. The backend only accepts ADMIN (with MFA) for PATCH.
export default function MaintenanceControl() {
  const { language } = useLanguage();
  const { addToast } = useToast();
  const [enabled, setEnabled] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const ar = language === 'ar';

  useEffect(() => {
    let active = true;
    Promise.resolve(apiClient.maintenance?.getStatus?.())
      .then((value) => { if (active && value) { setEnabled(value.enabled === true); setLoaded(true); } })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const toggle = async () => {
    setBusy(true);
    try {
      const next = await apiClient.maintenance.setEnabled(!enabled);
      setEnabled(next.enabled === true);
      window.dispatchEvent(new CustomEvent(MAINTENANCE_UPDATED_EVENT, { detail: { enabled: next.enabled === true, canBypass: next.canBypass === true } }));
      addToast(ar ? 'تم تحديث وضع الصيانة' : 'Maintenance mode updated', 'success');
    } catch (error) {
      addToast(error?.message || (ar ? 'تعذر تحديث وضع الصيانة. تحقق من الاتصال والصلاحيات.' : 'Could not update maintenance mode.'), 'error');
    } finally { setBusy(false); }
  };

  return (
    <Card className="admin-premium-panel p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl border border-[color:rgb(var(--color-primary-rgb)/0.2)] bg-[color:rgb(var(--color-primary-rgb)/0.1)] text-[var(--color-primary)]"><Wrench className="h-5 w-5" /></span>
          <div>
            <h2 className="text-sm font-bold text-[var(--color-text)] sm:text-base">{ar ? 'التحكم في وضع الصيانة' : 'Maintenance control'}</h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{ar ? 'أوقف وصول العملاء مؤقتًا مع استمرار دخول الإدارة.' : 'Temporarily pause customer access while keeping admin access.'}</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[color:rgb(var(--color-border-rgb)/0.9)] px-3 py-1 text-xs text-[var(--color-text-secondary)]">
          <ShieldCheck className="h-4 w-4" />
          {!loaded ? (ar ? 'جارٍ التحميل' : 'Loading') : enabled ? (ar ? 'الصيانة مفعلة' : 'Maintenance on') : (ar ? 'المتجر يعمل' : 'Store online')}
        </span>
      </div>
      <Button type="button" onClick={toggle} disabled={!loaded || busy} variant={enabled ? 'outline' : 'primary'} className="mt-4">
        {enabled ? (ar ? 'إيقاف الصيانة' : 'Disable maintenance') : (ar ? 'تفعيل الصيانة' : 'Enable maintenance')}
      </Button>
    </Card>
  );
}
