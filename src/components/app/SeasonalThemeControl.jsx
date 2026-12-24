import React, { useEffect, useState } from 'react';
import { Minus, Plus, Save } from 'lucide-react';
import apiClient from '../../services/client';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../ui/Toast';
import Switch from '../ui/Switch';
import useSeasonalStore from '../../store/useSeasonalStore';
import { ChristmasBanner, TreeWithGifts } from '../seasonal/Christmas';

const OPTIONS = [
  ['snow', 'ثلج يتساقط على الصفحات', 'Falling snow on every page'],
  ['lights', 'أضواء ذهبية هادئة أعلى الموقع', 'Soft gold lights along the top'],
  ['gifts', 'شجرة وهدايا في ركن الشاشة (الكمبيوتر)', 'Tree and presents in the corner (desktop)'],
  ['banner', 'شريط تهنئة أعلى الصفحات', 'Greeting banner on top of pages'],
  ['santaHat', 'قبعة بابا نويل على الشعار', 'Santa hat on the logo'],
  ['navYear', 'رقم السنة في الشريط السفلي على الموبايل', 'Year digits in the mobile bottom bar'],
];

const fallbackYear = () => {
  const now = new Date();
  return now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
};

/** Admin: turn the Christmas look on / off, pick the year and the decorations. */
export default function SeasonalThemeControl() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const { addToast } = useToast();
  const setFromAdmin = useSeasonalStore((s) => s.setFromAdmin);
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient.platformTheme.getSeasonalAdmin()
      .then((value) => {
        if (!active) return;
        const c = { enabled: false, year: fallbackYear(), snow: true, lights: true, gifts: true, banner: true, santaHat: true, navYear: true, greetingAr: '', greetingEn: '', ...(value?.christmas || {}) };
        setForm(c);
        setSaved(JSON.stringify(c));
      })
      .catch(() => { if (active) addToast(ar ? 'تعذر تحميل إعداد الكريسماس.' : 'Could not load the Christmas setting.', 'error'); });
    return () => { active = false; };
  }, [ar, addToast]);

  if (!form) return null;
  const dirty = JSON.stringify(form) !== saved;
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const year = Number(form.year) || fallbackYear();

  const save = async () => {
    setBusy(true);
    try {
      const value = await apiClient.platformTheme.saveSeasonal({ christmas: { ...form, year } });
      const c = { ...form, ...(value?.christmas || {}) };
      setForm(c);
      setSaved(JSON.stringify(c));
      setFromAdmin(value);
      addToast(c.enabled
        ? (ar ? `تم تفعيل شكل الكريسماس ${c.year} 🎄` : `Christmas ${c.year} look is on 🎄`)
        : (ar ? 'تم إيقاف شكل الكريسماس.' : 'Christmas look is off.'), 'success');
    } catch (err) {
      addToast(err?.response?.data?.message || (ar ? 'تعذر الحفظ. راجع السنة والنصوص.' : 'Could not save.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm text-white placeholder:text-white/45 focus:border-amber-300/60 focus:outline-none';

  return (
    <section
      className="relative overflow-hidden rounded-3xl border border-[#e0b45a]/40 p-5 text-white shadow-lg"
      style={{ background: 'radial-gradient(circle at 90% 0%, rgb(224 180 90 / 0.18), transparent 42%), radial-gradient(circle at 0% 100%, rgb(109 15 29 / 0.4), transparent 50%), linear-gradient(135deg, #1b1112, #100b0c 55%, #1d0f10)' }}
      dir={ar ? 'rtl' : 'ltr'}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <TreeWithGifts className="h-14 w-14 shrink-0" />
          <div>
            <h2 className="text-lg font-black">{ar ? 'شكل الكريسماس والسنة الجديدة' : 'Christmas & New Year look'}</h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-white/80">
              {ar
                ? 'زينة احتفالية فوق شكل المنصة الحالي دون تغيير الثيم: ثلج وأضواء وهدايا وتهنئة بالسنة. تظهر لكل الزوار فور الحفظ، ويمكن إيقافها من نفس الزر.'
                : 'Festive decorations on top of the current theme: snow, lights, presents and a greeting with the year. Visible to everyone right after saving.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl bg-black/20 px-3 py-2">
          <span className="text-sm font-black">{form.enabled ? (ar ? 'مفعّل' : 'On') : (ar ? 'متوقف' : 'Off')}</span>
          <Switch checked={form.enabled} onChange={(v) => set({ enabled: v })} aria-label={ar ? 'تشغيل شكل الكريسماس' : 'Christmas look switch'} />
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[14rem_1fr]">
        <div>
          <p className="mb-1.5 text-xs font-bold text-white/85">{ar ? 'السنة المكتوبة في التهنئة' : 'Year shown in the greeting'}</p>
          <div className="flex items-center gap-2">
            <button type="button" className="grid h-10 w-10 place-items-center rounded-xl border border-white/20 bg-black/20" onClick={() => set({ year: Math.max(2024, year - 1) })} aria-label={ar ? 'السنة السابقة' : 'Previous year'}><Minus className="h-4 w-4" /></button>
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              className={`${input} text-center font-['Orbitron'] text-lg font-black text-amber-200`}
              value={form.year}
              onChange={(e) => set({ year: e.target.value.replace(/[^\d]/g, '').slice(0, 4) })}
              aria-label={ar ? 'السنة' : 'Year'}
            />
            <button type="button" className="grid h-10 w-10 place-items-center rounded-xl border border-white/20 bg-black/20" onClick={() => set({ year: Math.min(2100, year + 1) })} aria-label={ar ? 'السنة التالية' : 'Next year'}><Plus className="h-4 w-4" /></button>
          </div>
          <p className="mt-1 text-[0.66rem] text-white/65">{ar ? 'مثال: 2027 ثم 2028 وهكذا.' : 'e.g. 2027, then 2028…'}</p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {OPTIONS.map(([key, labelAr, labelEn]) => (
            <label key={key} className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-black/15 px-3 py-2">
              <span className="text-xs font-bold">{ar ? labelAr : labelEn}</span>
              <Switch size="sm" checked={Boolean(form[key])} onChange={(v) => set({ [key]: v })} aria-label={ar ? labelAr : labelEn} />
            </label>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-white/85">{ar ? 'نص التهنئة بالعربي (اختياري)' : 'Arabic greeting (optional)'}</span>
          <input className={input} dir="rtl" maxLength={120} value={form.greetingAr} placeholder="كل عام وأنتم بخير، وشكرًا لكونكم معنا…" onChange={(e) => set({ greetingAr: e.target.value.replace(/[<>]/g, '') })} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-white/85">{ar ? 'نص التهنئة بالإنجليزي (اختياري)' : 'English greeting (optional)'}</span>
          <input className={input} dir="ltr" maxLength={120} value={form.greetingEn} placeholder="Thank you for being with us…" onChange={(e) => set({ greetingEn: e.target.value.replace(/[<>]/g, '') })} />
        </label>
      </div>

      {form.banner ? (
        <div className="mt-4">
          <p className="mb-1.5 text-xs font-bold text-white/85">{ar ? 'معاينة شريط التهنئة' : 'Greeting preview'}</p>
          <ChristmasBanner ar={ar} preview={{ ...form, year, banner: true }} />
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className={`text-xs font-bold ${dirty ? 'text-amber-200' : 'text-white/65'}`}>
          {dirty ? (ar ? '● تغييرات لم تُحفظ' : '● Unsaved changes') : (ar ? '✓ محفوظ' : '✓ Saved')}
        </p>
        <button type="button" disabled={busy || !dirty} onClick={() => void save()} className="inline-flex items-center gap-2 rounded-xl bg-amber-300 px-5 py-2 text-sm font-black text-[#3a1206] disabled:opacity-50">
          <Save className="h-4 w-4" />
          {busy ? (ar ? 'جارٍ الحفظ…' : 'Saving…') : (ar ? 'حفظ' : 'Save')}
        </button>
      </div>
    </section>
  );
}
