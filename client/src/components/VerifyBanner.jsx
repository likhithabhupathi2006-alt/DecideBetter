import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

export default function VerifyBanner() {
  const { user } = useAuth();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  if (!user || user.emailVerified) return null;

  const resend = async () => {
    setBusy(true); setMsg('');
    try { setMsg((await api.resendVerification()).message); } catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  return (
    <div className="verify-banner" role="status">
      <span>Please verify <strong>{user.email}</strong> to unlock shareable reports.</span>
      <button className="btn btn-sm btn-light" onClick={resend} disabled={busy}>{busy ? 'Sending…' : 'Resend email'}</button>
      {msg && <span className="small">{msg}</span>}
    </div>
  );
}
