import { useEffect, useState } from 'react';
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

  const [needsReauth, setNeedsReauth] = useState(false);
  const [busy, setBusy] = useState(false);
  const isAuthenticated = useAuthStore(
    (state) => state.isAuthenticated
  );

  useEffect(() => {
    if (!isAuthenticated) setNeedsReauth(false);
  }, [isAuthenticated]);

  useEffect(() => setReauthHandler(async () => {
    setNeedsReauth(true);
    throw new Error('REAUTH_REQUIRED');
  }), []);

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

  if (!needsReauth || !isAuthenticated) return null;

  return (
    <div role="dialog" aria-label="تأكيد الهوية"
      style={{
        position:'fixed',
        bottom:'24px',
        left:'50%',
        transform:'translateX(-50%)',
        width:'min(380px, 92vw)',
        background:'#ffffff',
        color:'#111827',
        padding:'24px',
        borderRadius:'16px',
        border:'1px solid #e5e7eb',
        boxShadow:'0 12px 40px #0002',
        zIndex:99999,
        direction:'rtl'
      }}>

      <h3 style={{fontSize:'18px',fontWeight:700}}>
        تأكيد الهوية
      </h3>

      <p style={{margin:'12px 0 20px',color:'#6b7280'}}>
        يرجى تأكيد تسجيل الدخول لإكمال هذا الإجراء.
      </p>

      <button type="button" disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);

          try {
            sessionStorage.setItem(
              REAUTH_RETURN_KEY,
              location.pathname + location.search
            );
          } catch {}

          try {
            await logout('reauth');
            setNeedsReauth(false);
            navigate('/login?reauth=1',{replace:true});
          } finally {
            setBusy(false);
          }
        }}
        style={{
          width:'100%',
          background:'#2563eb',
          color:'#fff',
          padding:'12px',
          borderRadius:'10px',
          fontWeight:600
        }}>
        متابعة
      </button>

      <button type="button" disabled={busy}
        onClick={() => setNeedsReauth(false)}
        style={{
          width:'100%',
          padding:'12px',
          marginTop:'6px',
          color:'#6b7280'
        }}>
        إلغاء
      </button>

    </div>
  );
};

export default SecurityBridge;
