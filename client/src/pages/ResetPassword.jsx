import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import AuthShell from '../components/AuthShell';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    try { setMessage((await api.resetPassword(token, password)).message); } catch (err) { setError(err.message); }
    setBusy(false);
  };

  return (
    <AuthShell>
      <h1>Choose a new password</h1>
      {!token ? <p className="error">This link is missing its token. <Link to="/forgot-password">Request a new one</Link></p> : message ? (
        <>
          <p className="ok" role="status">{message}</p>
          <Link className="btn" to="/login">Log in</Link>
        </>
      ) : (
        <form onSubmit={submit} className="stack">
          <label>New password
            <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <span className="hint">At least 8 characters.</span>
          </label>
          <label>Confirm password
            <input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button>
        </form>
      )}
    </AuthShell>
  );
}
