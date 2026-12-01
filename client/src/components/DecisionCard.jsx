import { Link } from 'react-router-dom';
import { isDue } from '../utils/dates';

const STATUS = { draft: 'Draft', decided: 'Decided', reviewed: 'Reviewed' };

export default function DecisionCard({ decision }) {
  const chosen = decision.options.find((o) => o._id === decision.selectedOptionId);
  const leader = decision.results?.[0];
  const hasScores = leader && leader.score > 0;
  const due = isDue(decision);
  return (
    <Link to={`/decisions/${decision._id}`} className="decision-card" data-cat={decision.category}>
      <div className="decision-card-top">
        <span className="cat"><i className="cat-dot" />{decision.category}{decision.isDemo && <em className="sample-tag">sample</em>}</span>
        {due ? <span className="badge badge-due">Review due</span> : <span className={`badge badge-${decision.status}`}>{STATUS[decision.status]}</span>}
      </div>
      <h3>{decision.title}</h3>
      <p className="muted">
        {chosen ? `Chose: ${chosen.name}` : hasScores ? `Leading: ${leader.name}` : `${decision.options.length} options, not yet rated`}
      </p>
      <div className="meter" aria-hidden="true"><span style={{ width: `${hasScores ? Math.min(leader.score * 10, 100) : 0}%` }} /></div>
      <p className="muted small">{hasScores ? `${leader.score.toFixed(1)} / 10 · ` : ''}Updated {new Date(decision.updatedAt).toLocaleDateString()}</p>
    </Link>
  );
}
