import { prettyDate } from '../utils/dates';

export default function MilestoneGrid({ items = [], showLocked = false }) {
  const list = showLocked ? items : items.filter((m) => m.achieved !== false);
  if (!list.length) return <p className="muted">No milestones yet. Your first decision unlocks one.</p>;
  return (
    <div className="milestones">
      {list.map((m) => {
        const done = m.achieved !== false;
        return (
          <div key={m.key} className={`milestone ${done ? 'is-done' : ''}`}>
            <span className="ms-icon" aria-hidden="true">{done ? '✓' : ''}</span>
            <div>
              <strong>{m.title}</strong>
              <p className="muted small">{m.description}</p>
              {done && m.date && <p className="small ms-date">{prettyDate(m.date)}</p>}
              {!done && m.progress && (
                <div className="ms-progress"><span style={{ width: `${(m.progress.value / m.progress.target) * 100}%` }} /><em>{m.progress.value}/{m.progress.target}</em></div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
