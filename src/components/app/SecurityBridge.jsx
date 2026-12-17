import { useEffect, useRef, useState } from 'react';
import realApi, { EMERGENCY_FREEZE_EVENT, setReauthHandler } from '../../services/realApi';
import useAuthStore from '../../store/useAuthStore';
import { useToast } from '../ui/Toast';

// Operation-specific MFA step-up. It never logs out a valid session.
const SecurityBridge = () => {
  const { addToast } = useToast();
  const [needsReauth, setNeedsReauth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tempToken, setTempToken] = useState(null);
  const [code, setCode] = useState('');
  const resolver = useRef(null);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  useEffect(() => {
    if (!isAuthenticated) {
      resolver.current?.reject(new Error('SESSION_CHANGED'));
      resolver.current = null;
      setNeedsReauth(false); setTempToken(null); setCode('');
    }
  }, [isAuthenticated]);

  useEffect(() => setReauthHandler(() => new Promise((resolve, reject) => {
    resolver.current = { resolve, reject };
    setTempToken(null); setCode(''); setNeedsReauth(true);
  })), []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handler = () => addToast('New financial dispatch is blocked. Verify any earlier operation before repeating it.', 'error');
    window.addEventListener(EMERGENCY_FREEZE_EVENT, handler);
    const revocationWarning = () => addToast('Signed out locally; server revocation could not be confirmed. / تم تسجيل الخروج محلياً وتعذر تأكيد الإلغاء من الخادم.', 'warning');
    window.addEventListener('auth:revocation-warning', revocationWarning);
    return () => { window.removeEventListener(EMERGENCY_FREEZE_EVENT, handler); window.removeEventListener('auth:revocation-warning', revocationWarning); };
  }, [addToast]);

  if (!needsReauth || !isAuthenticated) return null;
  const cancel = () => {
    resolver.current?.reject(new Error('REAUTH_CANCELLED'));
    resolver.current = null;
    setNeedsReauth(false); setTempToken(null); setCode('');
  };

  return <div role="dialog" aria-label="Confirm identity" style={{ position:'fixed', bottom:'24px', left:'50%', transform:'translateX(-50%)', width:'min(380px, 92vw)', background:'#fff', color:'#111827', padding:'24px', borderRadius:'16px', border:'1px solid #e5e7eb', boxShadow:'0 12px 40px #0002', zIndex:99999 }}>
    <h3 style={{ fontSize:'18px', fontWeight:700 }}>Confirm your identity</h3>
    <p style={{ margin:'12px 0 20px', color:'#6b7280' }}>A verification code is required for this sensitive action. Cancelling or entering an incorrect code does not end your session.</p>
    <button type="button" disabled={busy} onClick={async () => {
      if (busy) return;
      setBusy(true);
      try { const result = await realApi.auth.requestStepUp(); setTempToken(result.tempToken); }
      catch (error) { addToast(error?.message || 'Unable to request a verification code.', 'error'); }
      finally { setBusy(false); }
    }} style={{ width:'100%', background:'#2563eb', color:'#fff', padding:'12px', borderRadius:'10px', fontWeight:600 }}>{tempToken ? 'Send a new code' : 'Send verification code'}</button>
    {tempToken && <form onSubmit={async (event) => {
      event.preventDefault();
      if (busy || code.length !== 6) return;
      setBusy(true);
      try {
        const result = await realApi.auth.verifyStepUp({ tempToken, code });
        resolver.current?.resolve(result.token);
        resolver.current = null;
        setNeedsReauth(false); setTempToken(null); setCode('');
      } catch (error) { addToast(error?.message || 'Invalid verification code.', 'error'); }
      finally { setBusy(false); }
    }}>
      <input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="Verification code" style={{ width:'100%', boxSizing:'border-box', marginTop:'10px', padding:'12px', border:'1px solid #d1d5db', borderRadius:'10px' }} />
      <button type="submit" disabled={busy || code.length !== 6} style={{ width:'100%', marginTop:'8px', background:'#2563eb', color:'#fff', padding:'12px', borderRadius:'10px', fontWeight:600 }}>Confirm</button>
    </form>}
    <button type="button" disabled={busy} onClick={cancel} style={{ width:'100%', padding:'12px', marginTop:'6px', color:'#6b7280' }}>Cancel</button>
  </div>;
};

export default SecurityBridge;
