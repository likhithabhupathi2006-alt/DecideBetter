const pad = (n) => String(n).padStart(2, '0');
export const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const todayStr = () => fmt(new Date());
export const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return fmt(d); };

// A decision is "due" when you have chosen but not yet reflected, and the reminder date has arrived.
export const isDue = (d) => d.status === 'decided' && !!d.reviewOn && d.reviewOn.slice(0, 10) <= todayStr();

export function daysFromToday(dateStr) {
  const a = new Date(todayStr()); const b = new Date(dateStr.slice(0, 10));
  return Math.round((b - a) / 86400000);
}

export const prettyDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
