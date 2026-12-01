const { computeAnalytics } = require('../utils/analytics');
const { localDay, weekIdx } = require('../utils/time');

const DAY = 86400000;
const now = new Date('2026-10-29T10:00:00Z');
const criteria = [{ _id: 'c1', name: 'Pay', weight: 60 }, { _id: 'c2', name: 'Growth', weight: 40 }];
const options = [
  { _id: 'o1', name: 'A', ratings: [{ criterionId: 'c1', score: 9 }, { criterionId: 'c2', score: 8 }] },
  { _id: 'o2', name: 'B', ratings: [{ criterionId: 'c1', score: 3 }, { criterionId: 'c2', score: 4 }] },
];
const make = (i, ago, status, follow, extra = {}) => {
  const created = new Date(now - ago * DAY), dec = new Date(created.getTime() + DAY), rev = new Date(dec.getTime() + 25 * DAY);
  return {
    _id: `d${i}`, title: `T${i}`, category: 'career', status, criteria, options,
    selectedOptionId: status === 'draft' ? null : follow ? 'o1' : 'o2',
    createdAt: created, updatedAt: status === 'reviewed' ? rev : dec, decidedAt: status === 'draft' ? null : dec,
    reviewedAt: status === 'reviewed' ? rev : null, outcome: status === 'reviewed' ? { rating: follow ? 5 : 3 } : {},
    reviewOn: status === 'decided' ? new Date(now - 2 * DAY) : null, ...extra,
  };
};
const decisions = [make(1, 200, 'reviewed', true), make(2, 150, 'reviewed', true), make(3, 110, 'reviewed', false), make(4, 70, 'reviewed', true), make(5, 20, 'decided', true), make(6, 3, 'draft', true)];
const user = { createdAt: new Date(now - 400 * DAY), activity: { '2026-10-29': 2 } };
const run = (over = {}) => computeAnalytics({ decisions, user, now, tzOffset: -330, ...over });

test('time helpers respect the timezone offset', () => {
  expect(localDay('2026-10-29T20:00:00Z', -330)).toBe('2026-10-30'); // India is ahead of UTC
  expect(localDay('2026-10-29T20:00:00Z', 300)).toBe('2026-10-29');
  expect(weekIdx('2026-10-26')).toBe(weekIdx('2026-11-01')); // Monday and Sunday share a week
});

test('totals, reflection rate and due reviews', () => {
  const a = run();
  expect(a.totals).toEqual({ decisions: 6, drafts: 1, decided: 5, reviewed: 4 });
  expect(a.style.reflectionRate).toBe(0.8);
  expect(a.dueReviews).toBe(1);
});

test('numbers vs gut: followed rate and outcome averages', () => {
  const a = run();
  expect(a.style.followRate).toBe(0.8);
  expect(a.outcomes.avgWhenFollowedNumbers).toBe(5);
  expect(a.outcomes.avgWhenWentWithGut).toBe(3);
  expect(a.style.archetype.key).toBe('reflective');
});

test('streaks: activity today keeps the weekly streak alive', () => {
  const a = run();
  expect(a.consistency.weeklyStreak).toBeGreaterThanOrEqual(1);
  expect(a.consistency.weeklyAtRisk).toBe(false);
  expect(a.consistency.activeDays).toBeGreaterThan(5);
});

test('milestones unlock from counts', () => {
  const keys = run().milestones.filter((m) => m.achieved).map((m) => m.key);
  expect(keys).toEqual(expect.arrayContaining(['first-decision', 'first-choice', 'first-reflection', 'five-decisions', 'one-year']));
  expect(keys).not.toContain('ten-decisions');
});

test('sample data is excluded when includeDemo is false', () => {
  const withDemo = decisions.map((d) => ({ ...d, isDemo: true }));
  expect(computeAnalytics({ decisions: withDemo, user: {}, now, includeDemo: false }).totals.decisions).toBe(0);
  expect(computeAnalytics({ decisions: withDemo, user: {}, now }).hasDemo).toBe(true);
});

test('empty journals do not crash and show the beginner style', () => {
  const a = computeAnalytics({ decisions: [], user: {}, now });
  expect(a.totals.decisions).toBe(0);
  expect(a.style.archetype.key).toBe('beginner');
  expect(a.monthly).toHaveLength(12);
});
