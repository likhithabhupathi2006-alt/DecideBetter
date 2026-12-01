import { fmt } from '../utils/dates';

const WEEKS = 26;
const level = (n) => (!n ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4);

// GitHub-style grid: 26 weeks, one square per day, darker means more activity.
export default function Heatmap({ days = {}, endDate }) {
  const end = new Date(`${endDate || fmt(new Date())}T00:00:00Z`);
  const start = new Date(end.getTime() - (end.getUTCDay() + (WEEKS - 1) * 7) * 86400000);
  const cells = [];
  for (let i = 0; i < WEEKS * 7; i += 1) {
    const d = new Date(start.getTime() + i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const future = d > end;
    const n = days[key] || 0;
    cells.push(<span key={key} className={`heat lvl-${future ? 'x' : level(n)}`} title={future ? '' : `${key}: ${n} action${n === 1 ? '' : 's'}`} />);
  }
  return (
    <div>
      <div className="heatmap" role="img" aria-label="Activity over the last 26 weeks">{cells}</div>
      <div className="heat-legend"><span>Less</span>{[0, 1, 2, 3, 4].map((l) => <span key={l} className={`heat lvl-${l}`} />)}<span>More</span></div>
    </div>
  );
}
