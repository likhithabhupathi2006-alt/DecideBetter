import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { prettyDate } from '../utils/dates';

export default function ReportPanel({ disabledReason }) {
  const { user } = useAuth();
  const [reports, setReports] = useState([]);
  const [displayName, setDisplayName] = useState(user.name);
  const [includeDetails, setIncludeDetails] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.listReports().then((r) => setReports(r.reports)).catch(() => {}); }, []);
  const link = (t) => `${window.location.origin}/report/${t}`;

  const create = async () => {
    setError(''); setBusy(true);
    try {
      const r = await api.createReport({ displayName, includeDetails });
      setReports([r.report, ...reports]);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const copy = async (t) => {
    try { await navigator.clipboard.writeText(link(t)); setCopied(t); setTimeout(() => setCopied(''), 1800); } catch { window.prompt('Copy this link:', link(t)); }
  };
  const revoke = async (id) => {
    if (!window.confirm('Revoke this link? Anyone who has it will see an error.')) return;
    try { await api.deleteReport(id); setReports(reports.filter((r) => r._id !== id && r.id !== id)); } catch (e) { setError(e.message); }
  };

  return (
    <section className="panel stack" id="share">
      <h2>Share a verified report</h2>
      <p className="muted">
        A snapshot of your consistency, decision style and milestones, signed by DecideBetter so it cannot be edited after the fact.
        It shows numbers only. Sample data is never included.
      </p>

      {!user.emailVerified ? (
        <p className="warn">Verify your email address first. Reports are tied to a verified account.</p>
      ) : disabledReason ? (
        <p className="warn">{disabledReason}</p>
      ) : (
        <div className="stack">
          <label>Name shown on the report
            <input value={displayName} maxLength={60} onChange={(e) => setDisplayName(e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={includeDetails} onChange={(e) => setIncludeDetails(e.target.checked)} />
            <span>Also show what I value most (my top criteria names)<small className="hint">Decision titles, options, reasoning and reflections are never shared.</small></span>
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" onClick={create} disabled={busy}>{busy ? 'Signing report…' : 'Create report link'}</button>
        </div>
      )}

      {reports.length > 0 && (
        <ul className="report-list">
          {reports.map((r) => (
            <li key={r._id || r.id}>
              <div>
                <strong>{r.displayName}</strong>
                <span className="muted small">Created {prettyDate(r.createdAt)} · {r.views} view{r.views === 1 ? '' : 's'}{r.includeDetails ? ' · shows values' : ''}</span>
              </div>
              <div className="row">
                <button className="btn btn-sm" onClick={() => copy(r.token)}>{copied === r.token ? 'Copied' : 'Copy link'}</button>
                <a className="btn btn-sm btn-ghost" href={link(r.token)} target="_blank" rel="noreferrer">Open</a>
                <button className="btn btn-sm btn-danger" onClick={() => revoke(r._id || r.id)}>Revoke</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
