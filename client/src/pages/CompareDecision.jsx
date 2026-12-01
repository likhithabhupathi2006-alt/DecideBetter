import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api';
import { rankOptions, weightTotal } from '../utils/scoring';
import ScoreChart from '../components/ScoreChart';

export default function CompareDecision() {
  const { id } = useParams();
  const [decision, setDecision] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getDecision(id).then((r) => setDecision(r.decision)).catch((e) => setError(e.message));
  }, [id]);

  const results = useMemo(() => (decision ? rankOptions(decision.options, decision.criteria) : []), [decision]);
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!decision) return <p className="page-note">Loading comparison…</p>;

  const total = weightTotal(decision.criteria);
  const leader = results[0];
  const byId = Object.fromEntries(results.map((r) => [r.optionId, r]));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Compare: {decision.title}</h1>
          <p className="muted">Rankings, ratings, and how each score was calculated.</p>
        </div>
        <Link className="btn btn-ghost" to={`/decisions/${id}`}>Back to workspace</Link>
      </div>

      {total !== 100 && (
        <p className="banner warn" role="alert">
          Criterion weights total {total}, not 100, so these scores are not final. <Link to={`/decisions/${id}`}>Fix the weights</Link>
        </p>
      )}

      <section className="panel stack">
        <h2>Weighted scores</h2>
        <ScoreChart results={results} />
        {leader && leader.score > 0 && (
          <p>
            <strong>{leader.name}</strong> leads with {leader.score.toFixed(2)} out of 10.
            {results.filter((r) => r.rank === 1).length > 1 && ' It is tied with another option, so look at the pros, cons, and your priorities.'}
          </p>
        )}
      </section>

      <section className="panel stack">
        <h2>Ranking</h2>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Rank</th><th>Option</th><th>Score</th><th>Unrated criteria</th></tr></thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.optionId} className={r.optionId === decision.selectedOptionId ? 'is-chosen' : ''}>
                  <td>{r.rank}</td>
                  <td>{r.name}{r.optionId === decision.selectedOptionId && <span className="badge badge-decided">Your choice</span>}</td>
                  <td>{r.score.toFixed(2)}</td>
                  <td>{r.missing}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel stack">
        <h2>Ratings by criterion</h2>
        <p className="muted small">Each cell shows your rating, then its contribution to the final score.</p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Criterion</th><th>Weight</th>{decision.options.map((o) => <th key={o._id}>{o.name}</th>)}</tr>
            </thead>
            <tbody>
              {decision.criteria.map((c) => (
                <tr key={c._id}>
                  <td>{c.name}</td>
                  <td>{c.weight}%</td>
                  {decision.options.map((o) => {
                    const b = byId[o._id].breakdown.find((x) => x.criterionId === c._id);
                    return <td key={o._id}>{b.rated ? `${b.rating}/10` : 'Not rated'}<span className="th-sub">+{b.contribution.toFixed(2)}</span></td>;
                  })}
                </tr>
              ))}
              <tr className="total-row">
                <td>Total</td><td>{total}%</td>
                {decision.options.map((o) => <td key={o._id}>{byId[o._id].score.toFixed(2)}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel stack">
        <h2>How the score is calculated</h2>
        <p>
          For every criterion, the app multiplies its weight share (weight ÷ 100) by your rating share (rating ÷ 10).
          It adds these up and multiplies by 10, so the final score is out of 10.
        </p>
        <p className="muted">Higher ratings always mean better for you. For cost, give the cheaper option the higher rating.</p>
        {leader && (
          <p className="worked">
            Example for {leader.name}: {leader.breakdown.map((b) => `(${b.weight}÷100 × ${b.rating}÷10)`).join(' + ')} = {(leader.score / 10).toFixed(3)}, × 10 = <strong>{leader.score.toFixed(2)}</strong>
          </p>
        )}
      </section>

      <div className="row">
        <Link className="btn" to={`/decisions/${id}`}>{decision.selectedOptionId ? 'Edit your choice' : 'Record your choice'}</Link>
        {decision.selectedOptionId && <Link className="btn btn-ghost" to={`/decisions/${id}/review`}>Open journal</Link>}
      </div>
    </>
  );
}
