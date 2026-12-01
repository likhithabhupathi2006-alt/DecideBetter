// Read-through cache. Uses Redis when REDIS_URL is set (Upstash, Redis Cloud), otherwise an in-memory store,
// so the same code runs locally and in production. Tracks hits and misses so the app can show them.
let redis = null;
let driver = 'memory';
if (process.env.REDIS_URL && process.env.NODE_ENV !== 'test') {
  const Redis = require('ioredis');
  redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 2 });
  redis.on('error', (e) => console.error('[redis]', e.message));
  driver = 'redis';
}

const mem = new Map(); // key -> { v, exp }
const stats = { hits: 0, misses: 0, invalidations: 0 };

async function get(key) {
  if (redis) { try { const v = await redis.get(key); return v === null ? undefined : JSON.parse(v); } catch { return undefined; } }
  const e = mem.get(key);
  if (!e) return undefined;
  if (e.exp < Date.now()) { mem.delete(key); return undefined; }
  return e.v;
}
async function set(key, value, ttlSec) {
  if (redis) { try { await redis.set(key, JSON.stringify(value), 'EX', ttlSec); } catch { /* cache is best effort */ } return; }
  mem.set(key, { v: value, exp: Date.now() + ttlSec * 1000 });
}

// Returns { value, hit }. On a miss, runs fn() and stores the result for ttlSec seconds.
async function wrap(key, ttlSec, fn) {
  const cached = await get(key);
  if (cached !== undefined) { stats.hits += 1; return { value: cached, hit: true }; }
  stats.misses += 1;
  const value = await fn();
  await set(key, value, ttlSec);
  return { value, hit: false };
}

async function delPrefix(prefix) {
  stats.invalidations += 1;
  if (redis) {
    try {
      let cursor = '0';
      do {
        const [next, keys] = await redis.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
        cursor = next;
        if (keys.length) await redis.del(keys);
      } while (cursor !== '0');
    } catch { /* ignore */ }
    return;
  }
  for (const k of [...mem.keys()]) if (k.startsWith(prefix)) mem.delete(k);
}

// Anything that changes a user's data must call this so they never see stale analytics.
const invalidateUser = (userId) => Promise.all([delPrefix(`analytics:${userId}:`), delPrefix('admin:stats')]);

async function info() {
  const total = stats.hits + stats.misses;
  let keys = mem.size;
  if (redis) { try { keys = await redis.dbsize(); } catch { keys = null; } }
  return { driver, ...stats, hitRate: total ? Math.round((stats.hits / total) * 100) : null, keys };
}
const reset = () => { mem.clear(); stats.hits = 0; stats.misses = 0; stats.invalidations = 0; };

module.exports = { wrap, delPrefix, invalidateUser, info, reset };
