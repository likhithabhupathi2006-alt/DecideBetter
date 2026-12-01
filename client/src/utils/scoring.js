// Mirror of server/utils/scoring.js so the UI updates instantly as you type.
// Score = sum of (weight / 100) * (rating / 10), multiplied by 10 -> out of 10.
export const round = (n) => Math.round(n * 100) / 100;

export function weightTotal(criteria = []) {
  return round(criteria.reduce((sum, c) => sum + (Number(c.weight) || 0), 0));
}

export function scoreOption(option, criteria = []) {
  let total = 0;
  let missing = 0;
  const breakdown = criteria.map((c) => {
    const found = (option.ratings || []).find((r) => String(r.criterionId) === String(c._id));
    const hasScore = found && found.score !== '' && found.score != null;
    const rating = hasScore ? Number(found.score) : 0;
    if (!hasScore) missing += 1;
    const contribution = ((Number(c.weight) || 0) / 100) * (rating / 10) * 10;
    total += contribution;
    return { criterionId: String(c._id), name: c.name, weight: Number(c.weight) || 0, rating, rated: !!hasScore, contribution: round(contribution) };
  });
  return { optionId: String(option._id), name: option.name, score: round(total), missing, breakdown };
}

export function rankOptions(options = [], criteria = []) {
  const scored = options.map((o) => scoreOption(o, criteria)).sort((a, b) => b.score - a.score);
  let lastScore = null;
  let lastRank = 0;
  return scored.map((s, i) => {
    if (s.score !== lastScore) { lastRank = i + 1; lastScore = s.score; }
    return { ...s, rank: lastRank };
  });
}
