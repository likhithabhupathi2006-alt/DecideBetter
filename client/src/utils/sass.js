// Duolingo-style nudges: sassy, never mean. Picks one message by priority, and varies it by day.
const seedOf = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const pick = (list, seed) => list[seed % list.length];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function sassyMessage({ name, gapDays = 0, a }) {
  const first = (name || 'friend').split(' ')[0];
  const seed = seedOf(`${a?.today || ''}${first}`);
  if (!a) return { kicker: 'Your decision journal', headline: `Hi ${first}, what are you weighing today?`, sub: 'Score your options, record your reasoning, review the outcome later.' };

  const { totals, consistency: c, dueReviews, staleDrafts } = a;

  if (totals.decisions === 0)
    return { kicker: 'Blank page energy', headline: pick([`${first}, a blank journal. Bold strategy.`, `Nothing here yet, ${first}. Suspiciously decisive.`], seed), sub: 'Create your first decision. It takes two minutes. Probably less than you spent choosing what to watch last night.' };

  if (gapDays >= 30)
    return { kicker: 'Look who is back', headline: pick([`Oh, ${first}. Finally.`, `${first}! We almost sent a search party.`], seed), sub: `It has been ${gapDays} days.${totals.drafts ? ` ${plural(totals.drafts, 'draft')} waited patiently.` : ''}${c.longestWeeklyStreak ? ` Your streak did not, but it can be rebuilt.` : ''}` };

  if (gapDays >= 7)
    return { kicker: 'Welcome back', headline: `${gapDays} days away, ${first}. Bold.`, sub: 'The decisions did not make themselves. Let us pick up where you left off.' };

  if (dueReviews > 0)
    return { kicker: 'Overdue', headline: `${plural(dueReviews, 'past decision')} still waiting for a verdict.`, sub: 'Past-you made the call. Present-you owes it a follow-up. Two minutes, tops.' };

  if (staleDrafts?.length) {
    const d = staleDrafts[0];
    return { kicker: 'Unfinished business', headline: `“${d.title}” has been a draft for ${d.days} days.`, sub: 'Not deciding is also a decision. Usually not the best one.' };
  }

  if (c.weeklyAtRisk)
    return { kicker: 'Streak at risk', headline: `Your ${plural(c.weeklyStreak, 'week')} streak is on the line, ${first}.`, sub: 'Do one small thing this week: rate an option, write a reflection, anything. Do not let it die quietly.' };

  if (c.weeklyStreak >= 12)
    return { kicker: 'Consistency icon', headline: `${c.weeklyStreak} weeks straight. Who even are you?`, sub: 'Genuinely impressive. Your future self just sent a thank-you note.' };
  if (c.weeklyStreak >= 4)
    return { kicker: 'On a roll', headline: pick([`${c.weeklyStreak} weeks in a row. Okay, we see you, ${first}.`, `${c.weeklyStreak}-week streak. Do not look now, but you are a habit.`], seed), sub: 'Keep going. Consistency beats intensity, every single time.' };
  if (c.weeklyStreak >= 2)
    return { kicker: 'Building momentum', headline: `${c.weeklyStreak} weeks in a row. This is becoming a thing.`, sub: 'One more week and you will earn the 4-week streak milestone.' };
  if (c.weeklyStreak === 1 && c.longestWeeklyStreak <= 1)
    return { kicker: 'Week one', headline: 'Week one of the streak.', sub: 'Do not make it a one-week stand.' };

  if (c.longestWeeklyStreak >= 3 && c.weeklyStreak === 0)
    return { kicker: 'Streak ended', headline: `Your ${c.longestWeeklyStreak}-week streak ended. Rude, but fixable.`, sub: 'One decision this week and you are back in the game.' };

  if (totals.decided > 0 && totals.reviewed === 0)
    return { kicker: 'Plot twist needed', headline: `You make decisions but never look back, ${first}.`, sub: 'A journal with no ending is just a diary. Review one decision today.' };

  return { kicker: 'Your decision journal', headline: pick([`Back again, ${first}. Consistent. Suspiciously productive.`, `Hi ${first}, what are you weighing today?`], seed), sub: 'Score your options, record your reasoning, review the outcome later.' };
}
