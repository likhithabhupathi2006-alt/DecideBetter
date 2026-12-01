import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { daysFromToday } from '../utils/dates';
import { sassyMessage } from '../utils/sass';
import DecisionCard from '../components/DecisionCard';
import { CATEGORIES } from './CreateDecision';

const STATUSES = [['all', 'All'], ['draft', 'Drafts'], ['decided', 'Decided'], ['reviewed', 'Reviewed']];
const PAGE_SIZE = 9;

export default function Dashboard() {
  const { user, gapDays } = useAuth();
  const [data, setData] = useState(null); // one page of decisions from the server
  const [due, setDue] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [term, setTerm] = useState(''); // debounced search text
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('recent');

  useEffect(() => { const t = setTimeout(() => { setTerm(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const loadList = () => {
    setBusy(true);
    return api.listDecisions({ page, limit: PAGE_SIZE, q: term, status, category, sort })
      .then(setData).catch((e) => setError(e.message)).finally(() => setBusy(false));
  };
  const loadSide = () => {
    api.dueDecisions().then((r) => setDue(r.decisions)).catch(() => {});
    api.analytics().then((r) => setAnalytics(r.analytics)).catch(() => {});
  };
  useEffect(() => { loadList(); }, [page, term, status, category, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(loadSide, []);

  const demo = async (action) => {
    setDemoBusy(true); setError('');
    try { await (action === 'add' ? api.seedDemo() : api.clearDemo()); setPage(1); await loadList(); loadSide(); } catch (e) { setError(e.message); }
    setDemoBusy(false);
  };
  const pick = (setter) => (v) => { setter(v); setPage(1); };

  if (error && !data) return <p className="error" role="alert">{error}</p>;
  if (!data) return <p className="page-note">Loading your decisions…</p>;

  const filtered = q || status !== 'all' || category !== 'all';
  const msg = sassyMessage({ name: user.name, gapDays, a: analytics });
  const t = analytics?.totals;
  const stats = [
    { label: 'Total decisions', value: t ? t.decisions : data.counts.all },
    { label: 'Still drafts', value: t ? t.drafts : data.counts.draft },
    { label: 'Reflected on', value: t ? t.reviewed : data.counts.reviewed },
    { label: 'Chose the top score', value: analytics?.style.followRate == null ? '–' : `${Math.round(analytics.style.followRate * 100)}%` },
  ];

  return (
    <>
      <section className="hero">
        <div>
          <p className="hero-kicker">{msg.kicker}</p>
          <h1>{msg.headline}</h1>
          <p className="hero-sub">{msg.sub}</p>
        </div>
        <div className="row">
          <Link to="/decisions/new" className="btn btn-light">New decision</Link>
          <Link to="/analytics" className="btn btn-outline-light">See my progress</Link>
        </div>
      </section>

      {due.length > 0 && (
        <section className="due panel">
          <h2>Due for review</h2>
          <ul className="due-list">
            {due.map((d) => {
              const chosen = d.options.find((o) => o._id === d.selectedOptionId);
              const late = Math.abs(daysFromToday(d.reviewOn));
              return (
                <li key={d._id}>
                  <div>
                    <strong>{d.title}</strong>
                    <span className="muted small">You chose {chosen?.name} · {late === 0 ? 'due today' : `${late} day${late === 1 ? '' : 's'} overdue`}</span>
                  </div>
                  <Link to={`/decisions/${d._id}/review`} className="btn btn-sm">Reflect now</Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="stats">
        {stats.map((s) => (<div key={s.label} className="stat"><strong>{s.value}</strong><span>{s.label}</span></div>))}
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      {data.counts.all === 0 && !filtered ? (
        <div className="empty">
          <h2>Nothing here yet</h2>
          <p className="muted">Start with something you are weighing right now, or load a sample journal (14 decisions over seven months) to see the analytics come alive.</p>
          <div className="row">
            <Link to="/decisions/new" className="btn">Create your first decision</Link>
            <button className="btn btn-ghost" onClick={() => demo('add')} disabled={demoBusy}>{demoBusy ? 'Loading samples…' : 'Load sample journal'}</button>
          </div>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <input type="search" aria-label="Search decisions" placeholder="Search decisions or options" value={q} onChange={(e) => setQ(e.target.value)} />
            <select aria-label="Filter by category" value={category} onChange={(e) => pick(setCategory)(e.target.value)}>
              <option value="all">All categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
            </select>
            <select aria-label="Sort decisions" value={sort} onChange={(e) => pick(setSort)(e.target.value)}>
              <option value="recent">Recently updated</option>
              <option value="oldest">Oldest first</option>
              <option value="title">Title A to Z</option>
            </select>
          </div>
          <div className="chips" role="group" aria-label="Filter by status">
            {STATUSES.map(([key, label]) => (
              <button key={key} className={`chip ${status === key ? 'is-on' : ''}`} aria-pressed={status === key} onClick={() => pick(setStatus)(key)}>
                {label} <span>{data.counts[key]}</span>
              </button>
            ))}
          </div>

          {data.decisions.length === 0 ? (
            <p className="page-note">No decisions match these filters. <button className="link-btn" onClick={() => { setQ(''); setTerm(''); setStatus('all'); setCategory('all'); setPage(1); }}>Clear filters</button></p>
          ) : (
            <div className={`grid ${busy ? 'is-busy' : ''}`}>{data.decisions.map((d) => <DecisionCard key={d._id} decision={d} />)}</div>
          )}

          {data.pages > 1 && (
            <div className="pager">
              <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span className="muted small">Page {data.page} of {data.pages} · {data.total} decisions</span>
              <button className="btn btn-ghost btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}

          <p className="muted small foot">
            {analytics?.hasDemo
              ? <>Sample decisions are loaded. <button className="link-btn" onClick={() => demo('clear')} disabled={demoBusy}>Remove sample data</button></>
              : <>Want to explore? <button className="link-btn" onClick={() => demo('add')} disabled={demoBusy}>{demoBusy ? 'Loading…' : 'Load sample journal'}</button></>}
          </p>
        </>
      )}
    </>
  );
}
