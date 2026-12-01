// Score = sum of (weight / 100) * (rating / 10), multiplied by 10 -> out of 10.
// Higher ratings always mean "better for me", even for criteria like cost.
const round = (n) => Math.round(n * 100) / 100;

function weightTotal(criteria = []) {
  return round(criteria.reduce((sum, c) => sum + (Number(c.weight) || 0), 0));
}

function scoreOption(option, criteria = []) {
  let total = 0;
  let missing = 0;
  const breakdown = criteria.map((c) => {
    const found = (option.ratings || []).find((r) => String(r.criterionId) === String(c._id));
    const rating = found ? Number(found.score) : 0;
    if (!found) missing += 1;
    const contribution = (c.weight / 100) * (rating / 10) * 10;
    total += contribution;
    return { criterionId: String(c._id), name: c.name, weight: c.weight, rating, rated: !!found, contribution: round(contribution) };
  });
  return { optionId: String(option._id), name: option.name, score: round(total), missing, breakdown };
}

function rankOptions(options = [], criteria = []) {
  const scored = options.map((o) => scoreOption(o, criteria)).sort((a, b) => b.score - a.score);
  let lastScore = null;
  let lastRank = 0;
  return scored.map((s, i) => {
    if (s.score !== lastScore) { lastRank = i + 1; lastScore = s.score; }
    return { ...s, rank: lastRank };
  });
}

module.exports = { round, weightTotal, scoreOption, rankOptions };
