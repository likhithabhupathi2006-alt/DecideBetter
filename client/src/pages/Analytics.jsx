import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import Heatmap from '../components/Heatmap';
import MonthlyChart from '../components/MonthlyChart';
import MilestoneGrid from '../components/MilestoneGrid';
import StyleCard from '../components/StyleCard';
import ReportPanel from '../components/ReportPanel';

export default function Analytics() {
  const [a, setA] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.analytics().then((r) => setA(r.analytics)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const clearDemo = async () => { try { await api.clearDemo(); await load(); } catch (e) { setError(e.message); } };

  if (error && !a) return <p className="error" role="alert">{error}</p>;
  if (!a) return <p className="page-note">Crunching your numbers…</p>;

  const c = a.consistency;
  const realDecisions = a.totals.decisions; // includes sample data when loaded
  const maxVal = Math.max(1, ...a.values.map((v) => v.avgWeight));
  const stats = [
    { label: 'Weekly streak', value: `${c.weeklyStreak} wk`, sub: c.weeklyAtRisk ? 'at risk: do one thing this week' : `best: ${c.longestWeeklyStreak} wk` },
    { label: 'Active days', value: c.activeDays, sub: `${c.last12WeeksPct}% of the last 12 weeks` },
    { label: 'Reflection rate', value: a.style.reflectionRate === null ? '–' : `${Math.round(a.style.reflectionRate * 100)}%`, sub: `${a.totals.reviewed} of ${a.totals.decided} decisions` },
    { label: 'Average outcome', value: a.outcomes.avgRating ? `${a.outcomes.avgRating}/5` : '–', sub: a.outcomes.ratedCount ? `${a.outcomes.ratedCount} rated` : 'rate your reflections' },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Your progress</h1>
          <p className="muted">{realDecisions} decision{realDecisions === 1 ? '' : 's'} over {a.memberDays} day{a.memberDays === 1 ? '' : 's'} with DecideBetter.</p>
        </div>
        <a href="#share" className="btn btn-ghost">Share a report</a>
      </div>

      {a.hasDemo && (
        <p className="banner" role="status">
          You are looking at sample data. <button className="link-btn" onClick={clearDemo}>Remove sample data</button> when you are ready for the real thing. Sample data is never added to shared reports.
        </p>
      )}

      {realDecisions === 0 ? (
        <div className="empty">
          <h2>Nothing to analyse yet</h2>
          <p className="muted">Make a few decisions and this page fills up with streaks, patterns and milestones.</p>
          <Link className="btn" to="/decisions/new">Create a decision</Link>
        </div>
      ) : (
        <>
          <div className="stats">
            {stats.map((s) => (<div key={s.label} className="stat"><strong>{s.value}</strong><span>{s.label}</span><small>{s.sub}</small></div>))}
          </div>

          <section className="panel stack">
            <h2>Consistency</h2>
            <p className="muted small">Every square is a day. It lights up when you create, rate, choose or reflect.</p>
            <Heatmap days={a.heatmap} endDate={a.today} />
          </section>

          <section className="panel stack">
            <h2>Growth, last 12 months</h2>
            <MonthlyChart monthly={a.monthly} />
          </section>

          <div className="split">
            <section className="panel stack"><StyleCard style={a.style} outcomes={a.outcomes} /></section>
            <section className="panel stack">
              <h2>What you value most</h2>
              <p className="muted small">Your most used criteria and the average weight you give them.</p>
              {a.values.length === 0 ? <p className="muted">No criteria yet.</p> : (
                <ul className="values">
                  {a.values.map((v) => (
                    <li key={v.name}>
                      <div><strong>{v.name}</strong><span className="muted small">used {v.count}×</span></div>
                      <div className="vbar"><span style={{ width: `${(v.avgWeight / maxVal) * 100}%` }} /><em>{v.avgWeight}%</em></div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="panel stack">
            <h2>Milestones</h2>
            <MilestoneGrid items={a.milestones} showLocked />
          </section>
        </>
      )}

      <ReportPanel />
    </>
  );
}
