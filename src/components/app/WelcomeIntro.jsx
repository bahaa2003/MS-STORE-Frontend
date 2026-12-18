import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '../../utils/bodyScrollLock';
import { logoImage as logo } from '../../assets/optimized';
import './WelcomeIntro.css';

const BRAND_NAME = 'MS STORE';
const WELCOME_STORAGE_PREFIX = 'ms-store:welcome-seen:';

const hasSeenWelcome = (accountKeys) => {
  if (!accountKeys.length || typeof window === 'undefined') return true;
  try {
    return accountKeys.some((key) => window.localStorage.getItem(`${WELCOME_STORAGE_PREFIX}${key}`) === 'true');
  } catch {
    return false;
  }
};

// One-time welcome screen per customer account (remembered on this device).
const WelcomeIntro = ({ user, language = 'ar' }) => {
  const accountKeys = [...new Set([user?.id, user?._id, user?.email]
    .map((value) => String(value || '').trim().toLowerCase())
    .filter(Boolean))];
  const isArabic = language === 'ar';
  const buttonRef = useRef(null);
  const [isVisible, setIsVisible] = useState(() => accountKeys.length > 0 && !hasSeenWelcome(accountKeys));

  useBodyScrollLock(isVisible);

  useEffect(() => {
    if (isVisible) buttonRef.current?.focus();
  }, [isVisible]);

  const dismiss = () => {
    try {
      accountKeys.forEach((key) => window.localStorage.setItem(`${WELCOME_STORAGE_PREFIX}${key}`, 'true'));
    } catch {
      // The welcome screen can still be dismissed when storage is unavailable.
    }
    setIsVisible(false);
  };

  if (!isVisible || typeof document === 'undefined') return null;

  return createPortal(
    <button
      ref={buttonRef}
      type="button"
      className="ms-welcome"
      dir={isArabic ? 'rtl' : 'ltr'}
      onClick={dismiss}
      aria-label={isArabic ? `مرحبًا بك في ${BRAND_NAME}. اضغط في أي مكان للمتابعة` : `Welcome to ${BRAND_NAME}. Click anywhere to continue`}
    >
      <span className="ms-welcome__content">
        <img className="ms-welcome__robot" src={logo} alt="" width="320" height="320" />
        <span className="ms-welcome__title">{isArabic ? `مرحبًا بك في ${BRAND_NAME}` : `Welcome to ${BRAND_NAME}`}</span>
        <span className="ms-welcome__message">
          {isArabic ? 'كل خدماتك الرقمية في مكان واحد. جاهز تبدأ؟' : 'All your digital services in one place. Ready to begin?'}
        </span>
        <span className="ms-welcome__hint">{isArabic ? 'اضغط في أي مكان للمتابعة' : 'Click anywhere to continue'}</span>
      </span>
    </button>,
    document.body
  );
};

export default WelcomeIntro;
