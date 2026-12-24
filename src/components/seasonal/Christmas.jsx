import React, { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import useSeasonalStore from '../../store/useSeasonalStore';
// Light devices: no performance-mode helper on this site, so honour reduced motion and data saver.
const isLitePerformanceMode = () => typeof window !== 'undefined'
  && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData);
import './christmas.css';
export { navYearDigits } from '../../utils/christmasNav';

/**
 * Christmas & New Year decorations, shown only while the administrator has them on.
 * Look: "midnight & gold" (#100b0c, champagne gold, wine) with soft
 * snow, warm fairy lights and an emerald tree. Nothing here takes pointer events.
 */

// Deterministic pseudo-random so the snow looks the same on every render.
const rand = (seed) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};

// SVG ids must be unique per instance and safe inside url(#…).
const useSvgId = (prefix) => `${prefix}${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

const useViewportWidth = () => {
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1280 : window.innerWidth));
  useEffect(() => {
    let frame = 0;
    const onResize = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => setWidth(window.innerWidth)); };
    window.addEventListener('resize', onResize, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', onResize); };
  }, []);
  return width;
};

export const useChristmas = () => {
  const christmas = useSeasonalStore((s) => s.seasonal.christmas);
  return christmas?.enabled ? christmas : null;
};

/** Soft, round snow in three depths (far = small and slow, near = larger and blurred). */
const Snow = ({ width, lite }) => {
  const count = lite ? 8 : width < 640 ? 14 : width < 1100 ? 22 : 30;
  const flakes = useMemo(() => Array.from({ length: count }, (_, i) => {
    const depth = i % 3; // 0 far, 1 mid, 2 near
    const size = [2, 3.5, 6][depth] + rand(i + 11) * [1.2, 1.5, 2.5][depth];
    return {
      left: `${(rand(i + 1) * 100).toFixed(2)}%`,
      size: `${size.toFixed(1)}px`,
      dur: `${([22, 16, 12][depth] + rand(i + 21) * 8).toFixed(1)}s`,
      delay: `-${(rand(i + 31) * 24).toFixed(1)}s`,
      drift: `${Math.round((rand(i + 41) - 0.5) * [40, 70, 110][depth])}px`,
      op: ([0.55, 0.7, 0.45][depth] + rand(i + 51) * 0.2).toFixed(2),
      blur: `${[0, 0.3, 1.4][depth]}px`,
      rest: `${Math.round(rand(i + 61) * 90)}vh`,
    };
  }), [count]);
  return flakes.map((f, i) => (
    <span
      key={i}
      className="xmas-flake"
      style={{ left: f.left, '--size': f.size, '--dur': f.dur, '--delay': f.delay, '--drift': f.drift, '--op': f.op, '--blur': f.blur, '--rest': f.rest }}
    />
  ));
};

/** A fine gold wire with warm lights that breathe slowly (no blinking). */
const Garland = ({ width }) => {
  const n = Math.max(8, Math.min(22, Math.round(width / 88)));
  const seg = 100;
  let d = 'M0,2';
  for (let i = 0; i < n; i += 1) d += ` Q${i * seg + seg / 2},16 ${(i + 1) * seg},2`;
  return (
    <div className="xmas-garland">
      <svg viewBox={`0 0 ${n * seg} 20`} preserveAspectRatio="none" className="xmas-wire">
        <path d={d} fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          className={`xmas-light${i % 4 === 1 ? ' is-gold' : ''}`}
          style={{ left: `${((i + 0.5) / n) * 100}%`, '--delay': `${((i * 0.73) % 3.2).toFixed(2)}s` }}
        />
      ))}
    </div>
  );
};

/** Emerald tree with gold trim and two wrapped presents. */
export const TreeWithGifts = ({ className = 'h-24 w-24' }) => {
  const leaf = useSvgId('xmLeaf');
  const gold = useSvgId('xmGold');
  const wine = useSvgId('xmWine');
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={leaf} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f6b4f" />
          <stop offset="1" stopColor="#0b3326" />
        </linearGradient>
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbe7b0" />
          <stop offset="0.5" stopColor="#e0b45a" />
          <stop offset="1" stopColor="#a8701c" />
        </linearGradient>
        <linearGradient id={wine} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8e1b2e" />
          <stop offset="1" stopColor="#4e0c18" />
        </linearGradient>
      </defs>
      <rect x="55.5" y="90" width="9" height="10" rx="1.5" fill="#3a2418" />
      <path d="M60 18 L80 46 H71 L88 69 H78 L97 93 H23 L42 69 H32 L49 46 H40 Z" fill={`url(#${leaf})`} stroke={`url(#${gold})`} strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M45 54 Q60 61 75 52 M37 78 Q60 87 84 75" fill="none" stroke={`url(#${gold})`} strokeWidth="1.3" strokeLinecap="round" opacity=".9" />
      <circle cx="52" cy="43" r="2.3" fill={`url(#${gold})`} /><circle cx="68" cy="63" r="2.6" fill={`url(#${gold})`} />
      <circle cx="47" cy="68" r="2.4" fill="#f4ead6" /><circle cx="73" cy="84" r="2.6" fill={`url(#${gold})`} />
      <circle cx="50" cy="86" r="2.2" fill="#c2324a" /><circle cx="62" cy="36" r="1.8" fill="#f4ead6" />
      <path d="M60 4.5 l2.9 6 6.6.9-4.8 4.6 1.2 6.5L60 19.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" fill={`url(#${gold})`} />
      <rect x="76" y="92" width="24" height="20" rx="2.5" fill={`url(#${wine})`} />
      <rect x="86.5" y="92" width="3" height="20" fill={`url(#${gold})`} />
      <rect x="76" y="99" width="24" height="3" fill={`url(#${gold})`} />
      <path d="M88 92 c-6-7-11-1.5-4 0 M88 92 c6-7 11-1.5 4 0" stroke={`url(#${gold})`} strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="22" y="98" width="20" height="14" rx="2.5" fill="#f4ead6" />
      <rect x="30.5" y="98" width="3" height="14" fill={`url(#${gold})`} />
      <rect x="22" y="103" width="20" height="2.6" fill={`url(#${gold})`} />
    </svg>
  );
};

/** Santa hat for the logo: wine velvet with an ivory trim. */
export const SantaHat = ({ className = '' }) => {
  const velvet = useSvgId('xmVelvet');
  const fur = useSvgId('xmFur');
  return (
    <svg viewBox="0 0 64 52" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={velvet} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d02a42" />
          <stop offset="1" stopColor="#6d0f1d" />
        </linearGradient>
        <linearGradient id={fur} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e7dccb" />
        </linearGradient>
      </defs>
      <path d="M9 40 C13 19 30 5 47 10 C55 12.5 59.5 21 58 29 L50.5 27.5 C48.5 20 41 18.5 35 22 C27 27 23 35 23 41 Z" fill={`url(#${velvet})`} />
      <rect x="5" y="37.5" width="33" height="10" rx="5" fill={`url(#${fur})`} />
      <circle cx="57" cy="32.5" r="5.5" fill={`url(#${fur})`} />
    </svg>
  );
};

/** The Santa hat on the logo, only while Christmas is on and the hat option is enabled. */
export const ChristmasHat = ({ className = 'xmas-hat' }) => {
  const christmas = useChristmas();
  return christmas?.santaHat ? <SantaHat className={className} /> : null;
};

/** Home tab during Christmas: a warm house with a snowy roof, lit windows, a wreath and a Santa hat. */
export const ChristmasHouse = ({ className = '' }) => {
  const wall = useSvgId('xmWall');
  const roof = useSvgId('xmRoof');
  const glow = useSvgId('xmGlow');
  const velvet = useSvgId('xmHatV');
  return (
    <svg viewBox="0 0 64 60" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={wall} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd98f" />
          <stop offset="1" stopColor="#c4802c" />
        </linearGradient>
        <linearGradient id={roof} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e2283f" />
          <stop offset="1" stopColor="#8f0a1f" />
        </linearGradient>
        <radialGradient id={glow} cx="0.5" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#fff4c2" />
          <stop offset="1" stopColor="#ffb93a" />
        </radialGradient>
        <linearGradient id={velvet} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff3d55" />
          <stop offset="1" stopColor="#a30d22" />
        </linearGradient>
      </defs>
      <rect x="13" y="30" width="38" height="25" rx="3" fill={`url(#${wall})`} stroke="#6b3a12" strokeWidth="1.3" />
      <path d="M6 33 L32 11.5 L58 33 Z" fill={`url(#${roof})`} stroke="#5c0a14" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M6 33 L32 11.5 L58 33 L54 35.2 Q48.5 31 43.5 35 Q37.5 31 32 35 Q26.5 31 20.5 35 Q15.5 31 10 35.2 Z" fill="#ffffff" />
      <rect x="27" y="40" width="10" height="15" rx="2" fill="#6e3413" />
      <circle cx="32" cy="44.2" r="3.1" fill="none" stroke="#1f7a4d" strokeWidth="1.7" />
      <circle cx="32" cy="41.4" r="0.9" fill="#e2283f" />
      <circle cx="34.6" cy="49" r="0.9" fill="#ffd34d" />
      <rect x="16.5" y="38" width="7.5" height="7.5" rx="1.3" fill={`url(#${glow})`} stroke="#6b3a12" strokeWidth="1" />
      <rect x="40" y="38" width="7.5" height="7.5" rx="1.3" fill={`url(#${glow})`} stroke="#6b3a12" strokeWidth="1" />
      <path d="M20.2 38 V45.5 M16.5 41.7 H24 M43.7 38 V45.5 M40 41.7 H47.5" stroke="#6b3a12" strokeWidth="0.8" />
      {/* Santa hat sitting on the roof peak, its tip falling to the right */}
      <path d="M23.5 13.5 C24.5 5.5 31 1.8 38.5 2.8 C44 3.6 48 6.6 49.5 10.5 L45.6 12 C43.8 9.2 41.2 8.1 38.4 8.6 C41.4 10.4 42.2 12 41.6 13.5 Z" fill={`url(#${velvet})`} stroke="#6d0816" strokeWidth="0.8" strokeLinejoin="round" />
      <rect x="21" y="12.4" width="23" height="5.4" rx="2.7" fill="#ffffff" stroke="#d9d2c4" strokeWidth="0.6" />
      <circle cx="48.6" cy="12.2" r="3.3" fill="#ffffff" stroke="#d9d2c4" strokeWidth="0.6" />
      <circle cx="9" cy="56.2" r="2.3" fill="#ffffff" opacity=".92" /><circle cx="56" cy="56.2" r="2.7" fill="#ffffff" opacity=".92" />
    </svg>
  );
};

/** One digit of the year for the mobile bottom bar: bold gold with a 3D edge. */
export const NavYearDigit = ({ digit }) => (
  <span className="xmas-navdigit" data-digit={digit} aria-hidden="true">{digit}</span>
);

/** Bottom-bar icon while Christmas is on: the house for Home (value null), a year digit otherwise. */
export const ChristmasNavIcon = ({ value, active = false }) => (
  <span className={`xmas-navicon ${active ? 'is-active' : ''}`} data-testid="xmas-nav-icon" aria-hidden="true">
    {value === null ? <ChristmasHouse className="xmas-navhouse" /> : <NavYearDigit digit={value} />}
  </span>
);

/** Global layer: snow, lights along the top and a tree in the free corner. */
export const ChristmasLayer = () => {
  const christmas = useChristmas();
  const load = useSeasonalStore((s) => s.load);
  const width = useViewportWidth();
  const { pathname } = useLocation();
  // Admin screens are work tools: keep snow and lights, skip the corner art.
  const showCorner = width >= 1024 && !pathname.startsWith('/admin');
  useEffect(() => {
    void load();
    const refresh = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [load]);
  if (!christmas || typeof document === 'undefined') return null;
  const lite = isLitePerformanceMode();
  return createPortal(
    <div className="xmas-layer" aria-hidden="true" data-testid="christmas-layer">
      {christmas.lights ? <Garland width={width} /> : null}
      {christmas.snow ? <Snow width={width} lite={lite} /> : null}
      {christmas.gifts && showCorner ? <div className="xmas-corner"><TreeWithGifts className="h-[4.5rem] w-[4.5rem]" /></div> : null}
    </div>,
    document.body,
  );
};

export const christmasTitle = (christmas, ar) => (ar
  ? `عيد ميلاد مجيد وعام سعيد ${christmas.year}`
  : `Merry Christmas & Happy New Year ${christmas.year}`);

/** Greeting banner shown at the top of pages; each visitor can hide it for the year. */
export const ChristmasBanner = ({ ar = true, preview = null }) => {
  const live = useChristmas();
  const christmas = preview || live;
  const key = christmas ? `xmas-banner-${christmas.year}` : ''; // a hidden banner stays hidden for that year
  const [hidden, setHidden] = useState(() => {
    try { return Boolean(key && !preview && window.localStorage.getItem(key) === '1'); } catch { return false; }
  });
  useEffect(() => {
    if (preview || !key) return;
    try { setHidden(window.localStorage.getItem(key) === '1'); } catch { /* storage blocked */ }
  }, [key, preview]);
  if (!christmas || !christmas.banner || hidden) return null;
  const greeting = (ar ? christmas.greetingAr : christmas.greetingEn)
    || (ar
      ? 'كل عام وأنتم بخير. شكرًا لثقتكم في MS STORE، ونتمنى لكم عامًا جديدًا مليئًا بالنجاح.'
      : 'Season’s greetings from MS STORE. Thank you for your trust — wishing you a successful year ahead.');
  const close = () => {
    setHidden(true);
    try { window.localStorage.setItem(key, '1'); } catch { /* storage blocked */ }
  };
  return (
    <section className="xmas-banner" dir={ar ? 'rtl' : 'ltr'} aria-label={christmasTitle(christmas, ar)}>
      <span className="xmas-banner__baubles" aria-hidden="true"><i style={{ '--h': '22px' }} /><i style={{ '--h': '34px' }} /></span>
      <span className="xmas-banner__emblem" aria-hidden="true"><TreeWithGifts className="h-full w-full" /></span>
      <div className="xmas-banner__body">
        <p className="xmas-banner__eyebrow">{ar ? 'تهنئة الموسم' : 'Season’s Greetings'}</p>
        <p className="xmas-banner__title">
          <span>{ar ? 'عيد ميلاد مجيد وعام سعيد' : 'Merry Christmas & Happy New Year'}</span>
          <span className="xmas-banner__year" dir="ltr">{christmas.year}</span>
        </p>
        <p className="xmas-banner__text">{greeting}</p>
      </div>
      {!preview ? (
        <button type="button" onClick={close} className="xmas-banner__close" aria-label={ar ? 'إخفاء التهنئة' : 'Hide greeting'}>
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </section>
  );
};
