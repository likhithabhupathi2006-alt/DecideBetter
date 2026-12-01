const short = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' });

export default function MonthlyChart({ monthly = [] }) {
  const max = Math.max(1, ...monthly.map((m) => Math.max(m.created, m.reviewed)));
  return (
    <div>
      <div className="mchart" role="img" aria-label="Decisions made and reflections per month">
        {monthly.map((m) => (
          <div className="mcol" key={m.month} title={`${m.month}: ${m.created} decisions, ${m.reviewed} reflections`}>
            <div className="mbars">
              <span className="mbar a" style={{ height: `${(m.created / max) * 100}%` }} />
              <span className="mbar b" style={{ height: `${(m.reviewed / max) * 100}%` }} />
            </div>
            <span className="mlabel">{short(m.month)}</span>
          </div>
        ))}
      </div>
      <p className="legend"><span className="sw a" /> Decisions started <span className="sw b" /> Reflections written</p>
    </div>
  );
}
