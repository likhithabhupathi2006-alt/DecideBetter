process.env.AUTH_RATE_LIMIT = '5'; // set before the app loads so the limiter picks it up
const request = require('supertest');
const app = require('../app');

test('health check works without a database', async () => {
  const res = await request(app).get('/api/health');
  expect(res.status).toBe(200);
});

test('Helmet adds secure headers and hides Express', async () => {
  const res = await request(app).get('/api/health');
  expect(res.headers['x-content-type-options']).toBe('nosniff');
  expect(res.headers['x-frame-options']).toBeDefined();
  expect(res.headers['x-powered-by']).toBeUndefined();
});

test('private routes return 401 without the cookie', async () => {
  expect((await request(app).get('/api/decisions')).status).toBe(401);
  expect((await request(app).get('/api/admin/stats')).status).toBe(401);
});

test('writes without the CSRF header are blocked with 403', async () => {
  const res = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x' });
  expect(res.status).toBe(403);
});

test('bad input is rejected with 400 before touching the database', async () => {
  const res = await request(app).post('/api/auth/register').set('X-Requested-With', 'fetch').send({ name: 'A', email: 'bad', password: '123' });
  expect(res.status).toBe(400);
  expect(res.body.message).toMatch(/valid email/i);
});

test('malformed JSON gets a clean 400', async () => {
  const res = await request(app).post('/api/auth/login').set('X-Requested-With', 'fetch').set('Content-Type', 'application/json').send('{bad json');
  expect(res.status).toBe(400);
});

test('unknown API routes return 404 JSON', async () => {
  const res = await request(app).get('/api/nope');
  expect(res.status).toBe(404);
  expect(res.body.message).toBe('Route not found.');
});

test('rate limiter answers 429 after too many attempts', async () => {
  let last;
  for (let i = 0; i < 7; i += 1) last = await request(app).post('/api/auth/login').set('X-Requested-With', 'fetch').send({ email: '', password: '' });
  expect(last.status).toBe(429);
  expect(last.body.message).toMatch(/too many attempts/i);
});
