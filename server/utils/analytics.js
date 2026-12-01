const { rankOptions, round } = require('./scoring');
const { DAY, localDay, dayNum, weekIdx } = require('./time');

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, ' ');
const r1 = (n) => (n == null ? null : Math.round(n * 10) / 10);

// units: ascending unique integers (day numbers or week indexes). A streak that is one unit behind "now"
// is still alive (you have until the end of the current unit), so we flag it as at risk instead of zeroing it.
function runs(units, now) {
  let longest = 0, run = 0, prev = null;
  for (const u of units) { run = prev !== null && u === prev + 1 ? run + 1 : 1; longest = Math.max(longest, run); prev = u; }
  const set = new Set(units);
  const activeNow = set.has(now);
  let cur = 0, u = activeNow ? now : now - 1;
  while (set.has(u)) { cur += 1; u -= 1; }
  return { current: cur, longest, activeNow, atRisk: cur > 0 && !activeNow };
}

function pickArchetype(m) {
  if (m.decided < 3) return { key: 'beginner', name: 'The Beginner', blurb: 'Make a few more decisions and your style will start to show.' };
  if (m.reviewed >= 3 && m.reflectionRate >= 0.6) return { key: 'reflective', name: 'The Reflective Learner', blurb: 'You do not just decide, you look back. That feedback loop is the fastest way to improve.' };
  if (m.avgCriteria >= 4 && m.completion >= 0.9 && m.followRate !== null && m.followRate >= 0.7) return { key: 'analyst', name: 'The Analyst', blurb: 'You weigh several criteria, rate everything, and usually go with what the numbers say.' };
  if (m.followRate !== null && m.followRate < 0.5) return { key: 'gut', name: 'The Gut-Truster', blurb: 'You score your options, then often follow your instinct anyway. Worth checking how those calls turn out.' };
  if (m.medianDays !== null && m.medianDays <= 1) return { key: 'sprinter', name: 'The Sprinter', blurb: 'You decide fast, usually within a day. Speed is a strength when the stakes are small.' };
  return { key: 'balanced', name: 'The Balanced Decider', blurb: 'A steady mix of analysis and instinct, with no extreme habits either way.' };
}

function computeAnalytics({ decisions, user, now = new Date(), tzOffset = 0, includeDemo = true }) {
  const list = includeDemo ? decisions : decisions.filter((d) => !d.isDemo);
  const L = (d) => localDay(d, tzOffset);
  const today = L(now);
  const iso = (d) => (d ? new Date(d).toISOString() : null);

  // ---- activity days (timestamps of what you did, plus the daily action log) ----
  const dayCounts = {};
  const bump = (d) => { if (d) { const k = L(d); dayCounts[k] = (dayCounts[k] || 0) + 1; } };
  list.forEach((d) => { bump(d.createdAt); bump(d.decidedAt); bump(d.reviewedAt); bump(d.updatedAt); });
  const logged = user?.activity instanceof Map ? Object.fromEntries(user.activity) : user?.activity || {};
  Object.entries(logged).forEach(([k, v]) => { dayCounts[k] = Math.max(dayCounts[k] || 0, v); });

  const days = Object.keys(dayCounts).sort();
  const daily = runs([...new Set(days.map(dayNum))], dayNum(today));
  const weekUnits = [...new Set(days.map(weekIdx))].sort((a, b) => a - b);
  const thisWeek = weekIdx(today);
  const weekly = runs(weekUnits, thisWeek);
  const activeWeeks12 = weekUnits.filter((w) => w > thisWeek - 12).length;

  // ---- decisions ----
  const decided = list.filter((d) => d.selectedOptionId);
  const reviewed = list.filter((d) => d.status === 'reviewed');
  const decideAt = (d) => d.decidedAt || d.updatedAt;
  const reviewAt = (d) => d.reviewedAt || d.updatedAt;

  const daysToDecide = decided.map((d) => (new Date(decideAt(d)) - new Date(d.createdAt)) / DAY).filter((x) => x >= 0);

  const followMap = {};
  decided.forEach((d) => {
    const ranked = rankOptions(d.options, d.criteria);
    if (!ranked.length || ranked[0].score <= 0) return;
    followMap[String(d._id)] = ranked.filter((r) => r.rank === 1).some((r) => r.optionId === String(d.selectedOptionId));
  });
  const scoreable = Object.values(followMap);
  const followRate = scoreable.length ? scoreable.filter(Boolean).length / scoreable.length : null;

  const rated = reviewed.filter((d) => d.outcome?.rating);
  const ratingOf = (d) => d.outcome.rating;
  const ratedFollowed = rated.filter((d) => followMap[String(d._id)] === true).map(ratingOf);
  const ratedGut = rated.filter((d) => followMap[String(d._id)] === false).map(ratingOf);

  let slots = 0, filled = 0;
  list.forEach((d) => { slots += d.options.length * d.criteria.length; filled += d.options.reduce((n, o) => n + (o.ratings?.length || 0), 0); });
  const completion = slots ? filled / slots : 0;

  const reflectionRate = decided.length ? reviewed.length / decided.length : null;
  const style = {
    avgOptions: r1(avg(list.map((d) => d.options.length))),
    avgCriteria: r1(avg(list.map((d) => d.criteria.length))),
    ratingCompletion: round(completion),
    medianDaysToDecide: r1(median(daysToDecide)),
    followRate: followRate === null ? null : round(followRate),
    reflectionRate: reflectionRate === null ? null : round(reflectionRate),
  };
  const archetype = pickArchetype({
    decided: decided.length, reviewed: reviewed.length, reflectionRate: reflectionRate ?? 0,
    avgCriteria: style.avgCriteria ?? 0, completion, followRate, medianDays: style.medianDaysToDecide,
  });

  // ---- what you value ----
  const valueMap = {};
  list.forEach((d) => d.criteria.forEach((c) => {
    const k = norm(c.name);
    if (!k) return;
    valueMap[k] = valueMap[k] || { name: c.name.trim(), count: 0, weights: [] };
    valueMap[k].count += 1;
    valueMap[k].weights.push(c.weight);
  }));
  const values = Object.values(valueMap)
    .map((v) => ({ name: v.name, count: v.count, avgWeight: r1(avg(v.weights)) }))
    .sort((a, b) => b.count - a.count || b.avgWeight - a.avgWeight).slice(0, 6);

  const categoryMix = {};
  list.forEach((d) => { categoryMix[d.category] = (categoryMix[d.category] || 0) + 1; });

  // ---- growth over time (last 12 months) ----
  const [ty, tm] = today.split('-').map(Number);
  const months = [];
  for (let i = 11; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(ty, tm - 1 - i, 1));
    months.push(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  const countBy = (arr, getDate) => arr.reduce((acc, d) => { const k = L(getDate(d)).slice(0, 7); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  const createdBy = countBy(list, (d) => d.createdAt);
  const decidedBy = countBy(decided, decideAt);
  const reviewedBy = countBy(reviewed, reviewAt);
  const monthly = months.map((m) => ({ month: m, created: createdBy[m] || 0, decided: decidedBy[m] || 0, reviewed: reviewedBy[m] || 0 }));
  const monthDays = (m) => days.filter((d) => d.startsWith(m)).length;
  const cur = months[11], prev = months[10];
  const thisMonth = { decisions: createdBy[cur] || 0, reviews: reviewedBy[cur] || 0, activeDays: monthDays(cur) };
  const lastMonth = { decisions: createdBy[prev] || 0, reviews: reviewedBy[prev] || 0, activeDays: monthDays(prev) };

  // ---- milestones ----
  const createdSorted = list.map((d) => new Date(d.createdAt)).sort((a, b) => a - b);
  const decidedSorted = decided.map((d) => new Date(decideAt(d))).sort((a, b) => a - b);
  const reviewedSorted = reviewed.map((d) => new Date(reviewAt(d))).sort((a, b) => a - b);
  const memberSince = user?.createdAt ? new Date(user.createdAt) : createdSorted[0] || now;
  const memberDays = Math.floor((now - memberSince) / DAY);
  const countMs = (key, title, description, sorted, n) => ({ key, title, description, achieved: sorted.length >= n, date: sorted.length >= n ? iso(sorted[n - 1]) : null, progress: { value: Math.min(sorted.length, n), target: n } });
  const streakMs = (key, title, description, n) => ({ key, title, description, achieved: weekly.longest >= n, date: null, progress: { value: Math.min(weekly.longest, n), target: n } });
  const memberMs = (key, title, description, n) => ({ key, title, description, achieved: memberDays >= n, date: memberDays >= n ? iso(new Date(memberSince.getTime() + n * DAY)) : null, progress: { value: Math.min(memberDays, n), target: n } });
  const milestones = [
    countMs('first-decision', 'First decision', 'Started your decision journal.', createdSorted, 1),
    countMs('first-choice', 'First choice made', 'Committed to an option.', decidedSorted, 1),
    countMs('first-reflection', 'First reflection', 'Looked back at how a choice turned out.', reviewedSorted, 1),
    countMs('five-decisions', '5 decisions', 'Five decisions on record.', createdSorted, 5),
    countMs('five-reflections', '5 reflections', 'Reviewed five past decisions.', reviewedSorted, 5),
    countMs('ten-decisions', '10 decisions', 'Ten decisions on record.', createdSorted, 10),
    streakMs('streak-4', '4-week streak', 'Showed up four weeks in a row.', 4),
    countMs('twenty-five-decisions', '25 decisions', 'A real track record.', createdSorted, 25),
    streakMs('streak-12', '12-week streak', 'A full quarter of consistency.', 12),
    memberMs('one-year', 'One year in', 'A full year with your journal.', 365),
    countMs('fifty-decisions', '50 decisions', 'Half a hundred choices made on purpose.', createdSorted, 50),
    memberMs('two-years', 'Two years in', 'Two years of deliberate decisions.', 730),
  ];

  // ---- heatmap (last 26 weeks) ----
  const heatmap = {};
  const cutoff = dayNum(today) - 26 * 7 - 6;
  days.forEach((d) => { if (dayNum(d) >= cutoff) heatmap[d] = dayCounts[d]; });

  const dueReviews = list.filter((d) => d.status === 'decided' && d.reviewOn && new Date(d.reviewOn).toISOString().slice(0, 10) <= today).length;
  const staleDrafts = list
    .filter((d) => d.status === 'draft' && (now - new Date(d.updatedAt)) / DAY >= 14)
    .sort((a, b) => new Date(a.updatedAt) - new Date(b.updatedAt)).slice(0, 3)
    .map((d) => ({ id: String(d._id), title: d.title, days: Math.floor((now - new Date(d.updatedAt)) / DAY) }));

  return {
    today,
    memberSince: iso(memberSince),
    memberDays,
    hasDemo: decisions.some((d) => d.isDemo),
    totals: { decisions: list.length, drafts: list.filter((d) => d.status === 'draft').length, decided: decided.length, reviewed: reviewed.length },
    consistency: {
      activeDays: days.length,
      weeklyStreak: weekly.current, longestWeeklyStreak: weekly.longest, weeklyAtRisk: weekly.atRisk,
      dailyStreak: daily.current, longestDailyStreak: daily.longest,
      activeWeeksOf12: activeWeeks12, last12WeeksPct: Math.round((activeWeeks12 / 12) * 100),
    },
    style: { ...style, archetype },
    outcomes: {
      ratedCount: rated.length,
      avgRating: r1(avg(rated.map(ratingOf))),
      avgWhenFollowedNumbers: r1(avg(ratedFollowed)), followedCount: ratedFollowed.length,
      avgWhenWentWithGut: r1(avg(ratedGut)), gutCount: ratedGut.length,
    },
    values, categoryMix, monthly, thisMonth, lastMonth, milestones, heatmap,
    dueReviews, staleDrafts,
  };
}

module.exports = { computeAnalytics };
