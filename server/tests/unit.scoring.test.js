const { weightTotal, scoreOption, rankOptions } = require('../utils/scoring');

const criteria = [{ _id: 'a', name: 'Cost', weight: 60 }, { _id: 'b', name: 'Growth', weight: 40 }];
const opt = (id, name, a, b) => ({ _id: id, name, ratings: [a && { criterionId: 'a', score: a }, b && { criterionId: 'b', score: b }].filter(Boolean) });

test('weightTotal adds weights and ignores junk', () => {
  expect(weightTotal(criteria)).toBe(100);
  expect(weightTotal([{ weight: '30' }, { weight: 'x' }])).toBe(30);
});

test('score is the weighted average out of 10', () => {
  const r = scoreOption(opt('1', 'A', 8, 5), criteria);
  expect(r.score).toBe(6.8); // 0.6*8 + 0.4*5
  expect(r.missing).toBe(0);
  expect(r.breakdown[0].contribution).toBe(4.8);
});

test('missing ratings count as zero and are reported', () => {
  const r = scoreOption(opt('1', 'A', 10, null), criteria);
  expect(r.score).toBe(6);
  expect(r.missing).toBe(1);
});

test('rankOptions sorts best first and shares rank on ties', () => {
  const ranked = rankOptions([opt('1', 'Low', 2, 2), opt('2', 'High', 9, 9), opt('3', 'Tie', 9, 9)], criteria);
  expect(ranked[0].score).toBe(9);
  expect(ranked.map((r) => r.rank)).toEqual([1, 1, 3]);
  expect(ranked[2].name).toBe('Low');
});
