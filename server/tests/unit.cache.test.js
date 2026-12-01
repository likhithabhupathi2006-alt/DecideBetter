const cache = require('../utils/cache');

beforeEach(() => cache.reset());

test('first call is a miss, second is a hit, and the function runs once', async () => {
  const fn = jest.fn(async () => ({ n: 1 }));
  const a = await cache.wrap('k', 60, fn);
  const b = await cache.wrap('k', 60, fn);
  expect([a.hit, b.hit]).toEqual([false, true]);
  expect(b.value).toEqual({ n: 1 });
  expect(fn).toHaveBeenCalledTimes(1);
  const info = await cache.info();
  expect(info).toMatchObject({ driver: 'memory', hits: 1, misses: 1, hitRate: 50 });
});

test('invalidateUser clears that user only', async () => {
  await cache.wrap('analytics:u1:0', 60, async () => 1);
  await cache.wrap('analytics:u2:0', 60, async () => 2);
  await cache.invalidateUser('u1');
  expect((await cache.wrap('analytics:u1:0', 60, async () => 1)).hit).toBe(false);
  expect((await cache.wrap('analytics:u2:0', 60, async () => 2)).hit).toBe(true);
});

test('entries expire after their ttl', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:00Z'));
  await cache.wrap('t', 1, async () => 'x');
  jest.setSystemTime(new Date('2026-01-01T00:00:02Z'));
  expect((await cache.wrap('t', 1, async () => 'y')).value).toBe('y');
  jest.useRealTimers();
});
