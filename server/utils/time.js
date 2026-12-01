const DAY = 86400000;
// offset = JS Date#getTimezoneOffset() from the browser (minutes behind UTC; India = -330)
const localDay = (date, offset = 0) => new Date(new Date(date).getTime() - offset * 60000).toISOString().slice(0, 10);
const dayNum = (s) => Math.floor(Date.parse(`${s}T00:00:00Z`) / DAY);
const weekIdx = (s) => Math.floor((dayNum(s) + 3) / 7); // weeks start on Monday
const tzOffset = (req) => {
  const n = parseInt(req.headers['x-tz-offset'], 10);
  return Number.isFinite(n) && Math.abs(n) <= 900 ? n : 0;
};
module.exports = { DAY, localDay, dayNum, weekIdx, tzOffset };
