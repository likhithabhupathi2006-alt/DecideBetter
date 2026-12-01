import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import AuthShell from '../components/AuthShell';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setMessage(''); setBusy(true);
    try { setMessage((await api.forgotPassword(email)).message); } catch (err) { setError(err.message); }
    setBusy(false);
  };

  return (
    <AuthShell>
      <h1>Forgot your password?</h1>
      <p className="muted">It happens to the best decision makers. Enter your email and we will send a reset link.</p>
      <form onSubmit={submit} className="stack">
        <label>Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="ok" role="status">{message}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
      </form>
      <p className="muted"><Link to="/login">Back to log in</Link></p>
    </AuthShell>
  );
}
