import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { sassyMessage } from '../utils/sass';

const Arrow = ({ dir }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {dir === 'down' ? <path d="M7 7l10 10M17 8v9H8" /> : dir === 'up' ? <path d="M7 17L17 7M8 7h9v9" /> : <path d="M5 12h14" />}
  </svg>
);
const diff = (now, before) => { const d = now - before; return { text: d === 0 ? 'same as last month' : `${d > 0 ? '+' : ''}${d} vs last month`, dir: d > 0 ? 'up' : d < 0 ? 'down' : 'flat' }; };

function buildItems(a) {
  const c = a.consistency;
  const items = [];
  items.push({
    label: 'Weekly streak', value: `${c.weeklyStreak} wk`,
    ...(c.weeklyAtRisk ? { text: 'at risk, do one today', dir: 'down' }
      : c.weeklyStreak === 0 ? { text: 'restart this week', dir: 'down' }
      : c.weeklyStreak >= c.longestWeeklyStreak ? { text: 'personal best', dir: 'up' }
      : { text: `best is ${c.longestWeeklyStreak}`, dir: 'flat' }),
  });
  items.push({ label: 'Active days (month)', value: a.thisMonth.activeDays, ...diff(a.thisMonth.activeDays, a.lastMonth.activeDays) });
  items.push({ label: 'Decisions (month)', value: a.thisMonth.decisions, ...diff(a.thisMonth.decisions, a.lastMonth.decisions) });
  items.push({ label: 'Reflections (month)', value: a.thisMonth.reviews, ...diff(a.thisMonth.reviews, a.lastMonth.reviews) });
  if (a.style.followRate !== null) items.push({ label: 'Followed the numbers', value: `${Math.round(a.style.followRate * 100)}%`, text: 'of your choices', dir: 'flat' });
  if (a.outcomes.avgRating) items.push({ label: 'Avg outcome', value: `${a.outcomes.avgRating}/5`, text: `${a.outcomes.ratedCount} rated`, dir: a.outcomes.avgRating >= 3.5 ? 'up' : 'down' });
  items.push({ label: 'Reviews due', value: a.dueReviews, text: a.dueReviews ? 'overdue' : 'all clear', dir: a.dueReviews ? 'down' : 'up' });
  items.push({ label: 'Milestones', value: `${a.milestones.filter((m) => m.achieved).length}/${a.milestones.length}`, text: 'unlocked', dir: 'up' });
  return items;
}

export default function Ticker() {
  const { user, gapDays } = useAuth();
  const { pathname } = useLocation();
  const [a, setA] = useState(null);

  // Refresh on every page change so the numbers follow what you just did.
  useEffect(() => { api.analytics().then((r) => setA(r.analytics)).catch(() => {}); }, [pathname]);
  if (!a) return null;

  const msg = sassyMessage({ name: user.name, gapDays, a });
  const items = buildItems(a);
  const row = (suffix) => (
    <div className="ticker-row" aria-hidden={suffix ? 'true' : undefined} key={suffix}>
      <span className="tick tick-msg"><i className="pulse" />{msg.headline}</span>
      {items.map((it) => (
        <span className="tick" key={it.label}>
          <b>{it.label}</b>
          <span className="tick-val">{it.value}</span>
          <span className={`tick-delta ${it.dir}`}>{it.text} <Arrow dir={it.dir} /></span>
        </span>
      ))}
    </div>
  );

  return (
    <div className="ticker" role="region" aria-label="Your decision-making stats">
      <span className="ticker-tag"><i className="pulse" />{user.name.split(' ')[0]}'s stats</span>
      <div className="ticker-window"><div className="ticker-track">{row('')}{row('dup')}</div></div>
    </div>
  );
}
