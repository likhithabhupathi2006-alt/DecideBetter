const pct = (n) => (n === null || n === undefined ? '–' : `${Math.round(n * 100)}%`);

export default function StyleCard({ style, outcomes }) {
  const rows = [
    ['Options per decision', style.avgOptions ?? '–'],
    ['Criteria per decision', style.avgCriteria ?? '–'],
    ['Ratings filled in', pct(style.ratingCompletion)],
    ['Median time to decide', style.medianDaysToDecide === null ? '–' : style.medianDaysToDecide < 1 ? 'under a day' : `${style.medianDaysToDecide} days`],
    ['Chose the top score', pct(style.followRate)],
    ['Decisions reflected on', pct(style.reflectionRate)],
  ];
  const both = outcomes.followedCount > 0 && outcomes.gutCount > 0;
  return (
    <div className="stack">
      <div className="archetype">
        <span className="kicker">Your decision style</span>
        <h3>{style.archetype.name}</h3>
        <p>{style.archetype.blurb}</p>
      </div>
      <dl className="traits">
        {rows.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
      </dl>
      {both && (
        <div className="callout">
          <strong>Numbers vs gut</strong>
          <p>
            When you followed the highest score, outcomes averaged <b>{outcomes.avgWhenFollowedNumbers}/5</b> ({outcomes.followedCount}).
            When you went another way: <b>{outcomes.avgWhenWentWithGut}/5</b> ({outcomes.gutCount}).
          </p>
          <p className="muted small">Small samples can mislead. The more reflections you write, the more reliable this gets.</p>
        </div>
      )}
    </div>
  );
}
