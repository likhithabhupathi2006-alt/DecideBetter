import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import AuthShell from '../components/AuthShell';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState({ status: 'loading', message: '' });
  const ran = useRef(false); // React StrictMode runs effects twice in dev, but the token works only once

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const token = params.get('token');
    if (!token) return setState({ status: 'error', message: 'This link is missing its token.' });
    api.verifyEmail(token)
      .then((r) => { setState({ status: 'ok', message: r.message }); refreshUser(); })
      .catch((e) => setState({ status: 'error', message: e.message }));
  }, [params, refreshUser]);

  return (
    <AuthShell>
      <h1>Email verification</h1>
      {state.status === 'loading' && <p className="muted">Checking your link…</p>}
      {state.status === 'ok' && <p className="ok" role="status">{state.message}</p>}
      {state.status === 'error' && <p className="error" role="alert">{state.message}</p>}
      <Link className="btn" to={user ? '/dashboard' : '/login'}>{user ? 'Go to dashboard' : 'Log in'}</Link>
    </AuthShell>
  );
}
