import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../services/api';
import { prettyDate } from '../utils/dates';
import Heatmap from '../components/Heatmap';
import MonthlyChart from '../components/MonthlyChart';
import MilestoneGrid from '../components/MilestoneGrid';

const pct = (n) => (n === null || n === undefined ? '–' : `${Math.round(n * 100)}%`);

export default function PublicReport() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api.publicReport(token).then(setData).catch((e) => setError(e.message)); }, [token]);

  if (error) return <div className="empty"><h2>Report unavailable</h2><p className="muted">{error}</p><Link className="btn" to="/login">Go to DecideBetter</Link></div>;
  if (!data) return <p className="page-note">Checking signature…</p>;

  const { snapshot: s, verified, signature } = data;
  const c = s.consistency;
  const maxVal = Math.max(1, ...(s.values || []).map((v) => v.avgWeight));

  return (
    <article className="report">
      <header className="report-head">
        <div>
          <span className="kicker">Decision journal report</span>
          <h1>{s.displayName}</h1>
          <p>Journaling for {s.memberDays} day{s.memberDays === 1 ? '' : 's'}, since {prettyDate(s.memberSince)}</p>
        </div>
        <div className={`seal ${verified ? 'ok' : 'bad'}`}>
          <strong>{verified ? 'Verified' : 'Not verified'}</strong>
          <span>{verified ? 'Signed by DecideBetter' : 'This report was altered'}</span>
        </div>
      </header>

      <div className="stats">
        <div className="stat"><strong>{s.totals.decisions}</strong><span>Decisions</span></div>
        <div className="stat"><strong>{c.longestWeeklyStreak} wk</strong><span>Longest weekly streak</span></div>
        <div className="stat"><strong>{c.activeDays}</strong><span>Active days</span></div>
        <div className="stat"><strong>{pct(s.style.reflectionRate)}</strong><span>Reflected on</span></div>
      </div>

      <section className="panel archetype-panel">
        <span className="kicker">Decision-making style</span>
        <h2>{s.style.archetype.name}</h2>
        <p>{s.style.archetype.blurb}</p>
        <dl className="traits">
          <div><dt>Chose the top-scoring option</dt><dd>{pct(s.style.followRate)}</dd></div>
          <div><dt>Median time to decide</dt><dd>{s.style.medianDaysToDecide === null ? '–' : s.style.medianDaysToDecide < 1 ? 'under a day' : `${s.style.medianDaysToDecide} days`}</dd></div>
          <div><dt>Criteria per decision</dt><dd>{s.style.avgCriteria ?? '–'}</dd></div>
          <div><dt>Average outcome</dt><dd>{s.outcomes.avgRating ? `${s.outcomes.avgRating}/5` : '–'}</dd></div>
        </dl>
      </section>

      <section className="panel stack">
        <h2>Consistency</h2>
        <p className="muted small">Active in {c.activeWeeksOf12} of the last 12 weeks before this report was made.</p>
        <Heatmap days={s.heatmap} endDate={s.generatedAt.slice(0, 10)} />
      </section>

      <section className="panel stack">
        <h2>Growth</h2>
        <MonthlyChart monthly={s.monthly} />
      </section>

      {s.includeDetails && s.values?.length > 0 && (
        <section className="panel stack">
          <h2>What {s.displayName.split(' ')[0]} values most</h2>
          <ul className="values">
            {s.values.map((v) => (
              <li key={v.name}><div><strong>{v.name}</strong><span className="muted small">used {v.count}×</span></div><div className="vbar"><span style={{ width: `${(v.avgWeight / maxVal) * 100}%` }} /><em>{v.avgWeight}%</em></div></li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel stack">
        <h2>Milestones</h2>
        <MilestoneGrid items={s.milestones} />
      </section>

      <footer className="report-foot">
        <p><strong>{verified ? 'Signature valid' : 'Signature invalid'}:</strong> <code>{signature}</code></p>
        <p className="muted small">
          Generated {prettyDate(s.generatedAt)}. Verified means DecideBetter produced these numbers from the account's recorded activity
          and the report has not been changed since. It shows how consistently someone journals, not whether their decisions were good.
          Titles, options and reflections are never included.
        </p>
        <div className="row no-print">
          <button className="btn" onClick={() => window.print()}>Print or save as PDF</button>
          <Link className="btn btn-ghost" to="/register">Start your own journal</Link>
        </div>
      </footer>
    </article>
  );
}
