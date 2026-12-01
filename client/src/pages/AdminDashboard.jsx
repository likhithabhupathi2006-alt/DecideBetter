import { useCallback, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import { prettyDate } from '../utils/dates';

const COLORS = ['#6c47ff', '#0ea5e9', '#ec4899', '#f59e0b', '#64748b'];
const axis = { fill: 'var(--muted)', fontSize: 12 };
const tip = { contentStyle: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--ink)' } };

function Chart({ title, note, children }) {
  return (
    <section className="panel stack">
      <div><h2>{title}</h2>{note && <p className="muted small">{note}</p>}</div>
      <div style={{ width: '100%', height: 240 }}>{children}</div>
    </section>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [cache, setCache] = useState(null);
  const [users, setUsers] = useState(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [error, setError] = useState('');
  const [job, setJob] = useState('');

  const loadStats = () => {
    api.adminStats().then((r) => setStats(r.stats)).catch((e) => setError(e.message));
    api.adminCache().then((r) => setCache(r.cache)).catch(() => {});
  };
  const loadUsers = useCallback(() => api.adminUsers({ page, limit: 8, q: term }).then(setUsers).catch((e) => setError(e.message)), [page, term]);

  useEffect(loadStats, []);
  useEffect(() => { loadUsers(); }, [loadUsers]);
  useEffect(() => { const t = setTimeout(() => { setTerm(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const remove = async (u) => {
    if (!window.confirm(`Delete ${u.name} and all their decisions? This cannot be undone.`)) return;
    try { await api.adminDeleteUser(u._id); loadUsers(); loadStats(); } catch (e) { setError(e.message); }
  };
  const runJob = async () => {
    setJob('Running…');
    try { const r = (await api.adminRunReminders()).result; setJob(`Done: ${r.decisionsDue} decisions due, ${r.emails} email(s) sent.`); } catch (e) { setJob(e.message); }
  };

  if (error && !stats) return <p className="error" role="alert">{error}</p>;
  if (!stats) return <p className="page-note">Loading platform stats…</p>;
  const t = stats.totals;
  const cards = [
    ['Users', t.users], ['Verified', `${t.users ? Math.round((t.verifiedUsers / t.users) * 100) : 0}%`], ['Decisions', t.decisions],
    ['Reflected on', `${t.reflectionRate}%`], ['Avg outcome', t.avgOutcome ? `${t.avgOutcome}/5` : '–'], ['Reports shared', t.reports],
  ];

  return (
    <>
      <div className="page-head">
        <div><h1>Admin dashboard</h1><p className="muted">Platform-wide numbers from MongoDB aggregation pipelines. You see totals only, never anyone's decisions.</p></div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="stats">{cards.map(([label, value]) => (<div key={label} className="stat"><strong>{value}</strong><span>{label}</span></div>))}</div>

      <div className="split">
        <Chart title="New users per month">
          <ResponsiveContainer><LineChart data={stats.signupsPerMonth}><CartesianGrid stroke="var(--line)" /><XAxis dataKey="month" tick={axis} /><YAxis allowDecimals={false} tick={axis} /><Tooltip {...tip} /><Line type="monotone" dataKey="count" stroke="#6c47ff" strokeWidth={3} dot /></LineChart></ResponsiveContainer>
        </Chart>
        <Chart title="Decisions per month">
          <ResponsiveContainer><BarChart data={stats.decisionsPerMonth}><CartesianGrid stroke="var(--line)" /><XAxis dataKey="month" tick={axis} /><YAxis allowDecimals={false} tick={axis} /><Tooltip {...tip} /><Bar dataKey="count" fill="#6c47ff" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
        </Chart>
        <Chart title="Decisions by category">
          <ResponsiveContainer><PieChart><Pie data={stats.byCategory} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2} label={({ name }) => name}>{stats.byCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip {...tip} /></PieChart></ResponsiveContainer>
        </Chart>
        <Chart title="Journey funnel" note="How far decisions get: draft, decided, reflected on.">
          <ResponsiveContainer><BarChart data={stats.funnel} layout="vertical"><CartesianGrid stroke="var(--line)" /><XAxis type="number" allowDecimals={false} tick={axis} /><YAxis type="category" dataKey="name" tick={axis} width={70} /><Tooltip {...tip} /><Bar dataKey="value" fill="#c8f135" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer>
        </Chart>
      </div>

      <Chart title="What users value most" note="Most used criteria across all decisions.">
        <ResponsiveContainer><BarChart data={stats.topCriteria}><CartesianGrid stroke="var(--line)" /><XAxis dataKey="name" tick={axis} /><YAxis allowDecimals={false} tick={axis} /><Tooltip {...tip} /><Bar dataKey="count" fill="#0ea5e9" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
      </Chart>

      <div className="split">
        <section className="panel stack">
          <h2>Cache</h2>
          <p className="muted small">Analytics and these stats are cached, and cleared whenever the data changes.</p>
          {cache ? (
            <dl className="traits">
              <div><dt>Driver</dt><dd>{cache.driver}</dd></div>
              <div><dt>Hit rate</dt><dd>{cache.hitRate === null ? '–' : `${cache.hitRate}%`}</dd></div>
              <div><dt>Hits / misses</dt><dd>{cache.hits} / {cache.misses}</dd></div>
              <div><dt>Keys / invalidations</dt><dd>{cache.keys} / {cache.invalidations}</dd></div>
            </dl>
          ) : <p className="muted">Loading…</p>}
          <button className="btn btn-ghost btn-sm" onClick={loadStats}>Refresh</button>
        </section>
        <section className="panel stack">
          <h2>Scheduled jobs</h2>
          <p className="muted small">Review reminders run daily at 08:00. Run one now to see it work.</p>
          <button className="btn btn-sm" onClick={runJob}>Run reminder job now</button>
          {job && <p role="status">{job}</p>}
        </section>
      </div>

      <section className="panel stack">
        <h2>Users</h2>
        <input type="search" aria-label="Search users" placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        {!users ? <p className="muted">Loading…</p> : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Verified</th><th>Decisions</th><th>Joined</th><th></th></tr></thead>
                <tbody>
                  {users.users.map((u) => (
                    <tr key={u._id}>
                      <td>{u.name}</td><td>{u.email}</td><td>{u.role}</td><td>{u.emailVerified ? 'Yes' : 'No'}</td><td>{u.decisions}</td><td>{prettyDate(u.createdAt)}</td>
                      <td>{u.role !== 'admin' && <button className="btn btn-sm btn-danger" onClick={() => remove(u)}>Delete</button>}</td>
                    </tr>
                  ))}
                  {users.users.length === 0 && <tr><td colSpan="7" className="muted">No users match.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span className="muted small">Page {users.page} of {users.pages} · {users.total} users</span>
              <button className="btn btn-ghost btn-sm" disabled={page >= users.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
