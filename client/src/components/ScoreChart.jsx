// Horizontal bar chart drawn with plain CSS: no chart library needed.
export default function ScoreChart({ results }) {
  if (!results?.length) return null;
  const top = Math.max(...results.map((r) => r.score));
  return (
    <ol className="chart" aria-label="Weighted score for each option, out of 10">
      {results.map((r) => {
        const leading = r.score === top && top > 0;
        return (
          <li key={r.optionId} className="chart-row">
            <span className="chart-label">{r.name}</span>
            <span className="chart-track">
              <span className={`chart-bar ${leading ? 'is-leading' : ''}`} style={{ width: `${Math.min(r.score * 10, 100)}%` }} />
            </span>
            <span className="chart-value">{r.score.toFixed(2)}</span>
          </li>
        );
      })}
    </ol>
  );
}
