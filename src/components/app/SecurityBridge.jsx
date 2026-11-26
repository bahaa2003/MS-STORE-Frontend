import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { EMERGENCY_FREEZE_EVENT, setReauthHandler } from '../../services/realApi';
import useAuthStore from '../../store/useAuthStore';
import { useToast } from '../ui/Toast';
import { REAUTH_RETURN_KEY } from '../../utils/reauthReturn';

/**
 * Bridges backend security responses to the UI:
 *  - 401 REAUTH_REQUIRED (privileged action with a stale login) → send the
 *    administrator back through login and remember where they were.
 *  - 503 EMERGENCY_FREEZE (financial containment) → clear, non-retryable notice.
 * Mounted inside the router and toast provider.
 */
const SecurityBridge = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const logout = useAuthStore((state) => state.logout);
  const { addToast } = useToast();

  useEffect(() => setReauthHandler(async () => {
    try {
      window.sessionStorage.setItem(REAUTH_RETURN_KEY, `${location.pathname}${location.search}`);
    } catch {
      // Storage is optional; the redirect still happens.
    }
    addToast(
      'هذا الإجراء يتطلب تسجيل الدخول من جديد. سجّل الدخول ثم أعد المحاولة. / This action needs a fresh login. Sign in again and retry.',
      'warning'
    );
    await logout('reauth');
    navigate('/login?reauth=1', { replace: true });
    throw new Error('REAUTH_REQUIRED');
  }), [addToast, location.pathname, location.search, logout, navigate]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handler = () => addToast(
      '?? ????? ???????? ???????. ?? ???? ????? ????? ????? ??? ?????? ???? ?? ????? ??? ???????. / New financial dispatch is blocked. An earlier operation may have completed; verify its status before repeating it.',
      'error'
    );
    window.addEventListener(EMERGENCY_FREEZE_EVENT, handler);
    const revocationWarning = () => addToast('تم الخروج من الجهاز، لكن تعذر تأكيد إلغاء الجلسة على الخادم. / Signed out locally; server revocation could not be confirmed.', 'warning');
    window.addEventListener('auth:revocation-warning', revocationWarning);
    return () => { window.removeEventListener(EMERGENCY_FREEZE_EVENT, handler); window.removeEventListener('auth:revocation-warning', revocationWarning); };
  }, [addToast]);

  return null;
};

export default SecurityBridge;
