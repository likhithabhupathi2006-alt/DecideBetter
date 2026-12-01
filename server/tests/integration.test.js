jest.mock('../utils/mailer', () => ({ ...jest.requireActual('../utils/mailer'), sendMail: jest.fn(async () => ({ dev: true })) }));
const request = require('supertest');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const app = require('../app');
const db = require('./helpers/db');
const cache = require('../utils/cache');
const { sendMail } = require('../utils/mailer');
const { runReviewReminders, cleanupExpiredTokens } = require('../jobs/reminders');
const User = require('../models/User');
const Decision = require('../models/Decision');
const Report = require('../models/Report');

const agent = () => request.agent(app).set('X-Requested-With', 'fetch').set('X-Tz-Offset', '-330');
const lastToken = () => { const call = sendMail.mock.calls[sendMail.mock.calls.length - 1][0]; return call.text.match(/token=([a-f0-9]+)/)[1]; };
const crit = [{ name: 'Cost', weight: 60 }, { name: 'Growth', weight: 40 }];
const draft = (title, extra = {}) => ({ title, category: 'career', criteria: crit, options: [{ name: 'A' }, { name: 'B' }], ...extra });

async function signup(email, name = 'Test User') {
  const a = agent();
  const res = await a.post('/api/auth/register').send({ name, email, password: 'password123' });
  expect(res.status).toBe(201);
  return a;
}
// Creates a decision, rates option A highest, and returns it
async function rated(a, title) {
  const created = (await a.post('/api/decisions').send(draft(title))).body.decision;
  const [c1, c2] = created.criteria; const [oa, ob] = created.options;
  const upd = await a.patch(`/api/decisions/${created._id}`).send({
    options: [
      { _id: oa._id, name: 'A', ratings: [{ criterionId: c1._id, score: 9 }, { criterionId: c2._id, score: 8 }] },
      { _id: ob._id, name: 'B', ratings: [{ criterionId: c1._id, score: 3 }, { criterionId: c2._id, score: 4 }] },
    ],
  });
  expect(upd.status).toBe(200);
  return upd.body.decision;
}

beforeAll(() => db.connect());
afterAll(() => db.disconnect());
beforeEach(() => { cache.reset(); sendMail.mockClear(); });

describe('authentication', () => {
  test('register sets an httpOnly cookie and never returns the token', async () => {
    const res = await request(app).post('/api/auth/register').set('X-Requested-With', 'fetch').send({ name: 'Ana', email: 'ana@test.com', password: 'password123' });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeUndefined();
    expect(res.body.user).toMatchObject({ email: 'ana@test.com', role: 'user', emailVerified: false });
    expect(res.headers['set-cookie'][0]).toMatch(/db_token=.*HttpOnly/i);
    expect(sendMail).toHaveBeenCalledTimes(1); // verification email
    const stored = await User.findOne({ email: 'ana@test.com' });
    expect(stored.passwordHash).not.toBe('password123'); // bcrypt hash
  });

  test('duplicate email gets 409, wrong password 401, correct login 200, logout clears the session', async () => {
    const a = await signup('dup@test.com');
    expect((await agent().post('/api/auth/register').send({ name: 'X', email: 'dup@test.com', password: 'password123' })).status).toBe(409);
    expect((await agent().post('/api/auth/login').send({ email: 'dup@test.com', password: 'wrong-password' })).status).toBe(401);
    expect((await a.get('/api/auth/me')).status).toBe(200);
    await a.post('/api/auth/logout');
    expect((await a.get('/api/auth/me')).status).toBe(401);
    const again = agent();
    expect((await again.post('/api/auth/login').send({ email: 'dup@test.com', password: 'password123' })).status).toBe(200);
    expect((await again.get('/api/auth/me')).body.user.email).toBe('dup@test.com');
  });

  test('email verification link verifies the account once', async () => {
    const a = await signup('verify@test.com');
    const token = lastToken();
    const ok = await agent().post('/api/auth/verify-email').send({ token });
    expect(ok.status).toBe(200);
    expect((await a.get('/api/auth/me')).body.user.emailVerified).toBe(true);
    expect((await agent().post('/api/auth/verify-email').send({ token })).status).toBe(400); // single use
    expect((await a.post('/api/auth/resend-verification')).status).toBe(400); // already verified
  });

  test('forgot + reset password: generic answer, new password works, old sessions end', async () => {
    const a = await signup('reset@test.com');
    const unknown = await agent().post('/api/auth/forgot-password').send({ email: 'nobody@test.com' });
    expect(unknown.status).toBe(200);
    sendMail.mockClear();
    const known = await agent().post('/api/auth/forgot-password').send({ email: 'reset@test.com' });
    expect(known.body.message).toBe(unknown.body.message); // does not reveal whether the account exists
    const token = lastToken();
    await new Promise((r) => setTimeout(r, 1200)); // old JWT must be older than the password change
    expect((await agent().post('/api/auth/reset-password').send({ token, password: 'brand-new-pass' })).status).toBe(200);
    expect((await a.get('/api/auth/me')).status).toBe(401);
    expect((await agent().post('/api/auth/login').send({ email: 'reset@test.com', password: 'password123' })).status).toBe(401);
    expect((await agent().post('/api/auth/login').send({ email: 'reset@test.com', password: 'brand-new-pass' })).status).toBe(200);
    expect((await agent().post('/api/auth/reset-password').send({ token, password: 'another-pass-1' })).status).toBe(400);
  });
});

describe('decisions: CRUD, scoring, pagination, ownership', () => {
  test('full lifecycle: create, rate, choose, review, delete', async () => {
    const a = await signup('life@test.com');
    const d = await rated(a, 'Which offer?');
    expect(d.weightTotal).toBe(100);
    expect(d.results[0]).toMatchObject({ name: 'A', score: 8.6, rank: 1 });

    expect((await a.patch(`/api/decisions/${d._id}/choose`).send({ selectedOptionId: 'f'.repeat(24) })).status).toBe(400);
    const choose = await a.patch(`/api/decisions/${d._id}/choose`).send({ selectedOptionId: d.options[0]._id, reasoning: 'Best score', assumptions: ['stable'], reviewOn: '2026-01-01' });
    expect(choose.body.decision).toMatchObject({ status: 'decided', reasoning: 'Best score' });
    expect(choose.body.decision.decidedAt).toBeTruthy();

    expect((await a.patch(`/api/decisions/${d._id}/review`).send({ actualOutcome: '' })).status).toBe(400);
    const review = await a.patch(`/api/decisions/${d._id}/review`).send({ actualOutcome: 'Went well', lessonsLearned: 'Plan ahead', rating: 5 });
    expect(review.body.decision).toMatchObject({ status: 'reviewed' });
    expect(review.body.decision.outcome.rating).toBe(5);

    expect((await a.delete(`/api/decisions/${d._id}`)).status).toBe(200);
    expect((await a.get(`/api/decisions/${d._id}`)).status).toBe(404);
  });

  test('cannot choose until weights total 100', async () => {
    const a = await signup('weights@test.com');
    const d = (await a.post('/api/decisions').send(draft('Weights', { criteria: [{ name: 'Only', weight: 50 }] }))).body.decision;
    const res = await a.patch(`/api/decisions/${d._id}/choose`).send({ selectedOptionId: d.options[0]._id });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/total 100/);
  });

  test('validation rejects bad payloads with 400', async () => {
    const a = await signup('bad@test.com');
    expect((await a.post('/api/decisions').send(draft('', {}))).status).toBe(400);
    expect((await a.post('/api/decisions').send(draft('One option', { options: [{ name: 'A' }] }))).status).toBe(400);
    expect((await a.post('/api/decisions').send(draft('Bad weight', { criteria: [{ name: 'X', weight: 500 }] }))).status).toBe(400);
  });

  test('server-side pagination, search, status and category filters', async () => {
    const a = await signup('pages@test.com');
    for (let i = 1; i <= 11; i += 1) await a.post('/api/decisions').send(draft(`Decision ${i}`, { category: i % 2 ? 'career' : 'personal' }));
    const p1 = (await a.get('/api/decisions?limit=9')).body;
    expect(p1.decisions).toHaveLength(9);
    expect(p1).toMatchObject({ page: 1, pages: 2, total: 11 });
    expect(p1.counts).toMatchObject({ all: 11, draft: 11 });
    expect((await a.get('/api/decisions?limit=9&page=2')).body.decisions).toHaveLength(2);
    expect((await a.get('/api/decisions?q=decision 11')).body.decisions).toHaveLength(1);
    expect((await a.get('/api/decisions?q=(')).status).toBe(200); // regex characters are escaped
    expect((await a.get('/api/decisions?category=personal&limit=50')).body.total).toBe(5);
    expect((await a.get('/api/decisions?status=reviewed')).body.total).toBe(0);
    expect((await a.get('/api/decisions?sort=title&limit=50')).body.decisions[0].title).toBe('Decision 1');
    expect((await a.get('/api/decisions?limit=999')).status).toBe(400);
  });

  test('users cannot read, change or delete each other’s decisions', async () => {
    const alice = await signup('alice@test.com');
    const bob = await signup('bob@test.com');
    const d = await rated(alice, 'Alice private');
    expect((await bob.get(`/api/decisions/${d._id}`)).status).toBe(404);
    expect((await bob.patch(`/api/decisions/${d._id}`).send({ title: 'Hacked' })).status).toBe(404);
    expect((await bob.delete(`/api/decisions/${d._id}`)).status).toBe(404);
    expect((await bob.get('/api/decisions')).body.total).toBe(0);
    expect((await alice.get(`/api/decisions/${d._id}`)).body.decision.title).toBe('Alice private');
  });

  test('due endpoint lists decisions whose review date has arrived', async () => {
    const a = await signup('due@test.com');
    const d = await rated(a, 'Due soon');
    await a.patch(`/api/decisions/${d._id}/choose`).send({ selectedOptionId: d.options[0]._id, reviewOn: '2020-01-01' });
    const due = (await a.get('/api/decisions/due')).body.decisions;
    expect(due).toHaveLength(1);
    expect(due[0].title).toBe('Due soon');
  });

  test('sample journal loads once and can be removed', async () => {
    const a = await signup('demo@test.com');
    expect((await a.post('/api/decisions/demo')).status).toBe(201);
    expect((await a.post('/api/decisions/demo')).status).toBe(409);
    expect((await a.get('/api/decisions?limit=50')).body.total).toBe(14);
    expect((await a.delete('/api/decisions/demo')).body.removed).toBe(14);
  });
});

describe('analytics + caching', () => {
  test('first request is a MISS, the next a HIT, and a write invalidates it', async () => {
    const a = await signup('cache@test.com');
    const first = await a.get('/api/analytics');
    const second = await a.get('/api/analytics');
    expect(first.headers['x-cache']).toBe('MISS');
    expect(second.headers['x-cache']).toBe('HIT');
    expect(second.body.analytics.totals.decisions).toBe(0);

    await a.post('/api/decisions').send(draft('Invalidates cache'));
    const third = await a.get('/api/analytics');
    expect(third.headers['x-cache']).toBe('MISS');
    expect(third.body.analytics.totals.decisions).toBe(1);
    expect((await cache.info()).hits).toBeGreaterThanOrEqual(1);
  });

  test('one user’s cache never leaks to another', async () => {
    const a = await signup('c1@test.com'); const b = await signup('c2@test.com');
    await a.post('/api/decisions').send(draft('Only A'));
    await a.get('/api/analytics');
    expect((await b.get('/api/analytics')).body.analytics.totals.decisions).toBe(0);
  });
});

describe('verified reports', () => {
  test('need a verified email, exclude sample data, are signed, and detect tampering', async () => {
    const a = await signup('report@test.com');
    await rated(a, 'Real one');
    expect((await a.post('/api/reports').send({})).status).toBe(403); // not verified yet
    await User.updateOne({ email: 'report@test.com' }, { emailVerified: true });

    await a.post('/api/decisions/demo');
    const made = await a.post('/api/reports').send({ displayName: 'Report Person', includeDetails: false });
    expect(made.status).toBe(201);
    const { token } = made.body.report;

    const pub = await request(app).get(`/api/reports/public/${token}`); // no login needed
    expect(pub.status).toBe(200);
    expect(pub.body.verified).toBe(true);
    expect(pub.body.snapshot.totals.decisions).toBe(1); // 14 sample decisions were left out
    expect(pub.body.snapshot.values).toEqual([]);
    expect(JSON.stringify(pub.body.snapshot)).not.toMatch(/Real one/); // titles are never included

    await Report.updateOne({ token }, { $set: { 'snapshot.totals.decisions': 999 } }); // someone edits the numbers
    expect((await request(app).get(`/api/reports/public/${token}`)).body.verified).toBe(false);

    const list = (await a.get('/api/reports')).body.reports;
    expect((await a.delete(`/api/reports/${list[0].id}`)).status).toBe(200);
    expect((await request(app).get(`/api/reports/public/${token}`)).status).toBe(404);
  });

  test('reports require at least one real decision', async () => {
    const a = await signup('empty@test.com');
    await User.updateOne({ email: 'empty@test.com' }, { emailVerified: true });
    expect((await a.post('/api/reports').send({})).status).toBe(400);
  });
});

describe('role-based access: admin', () => {
  async function adminAgent() {
    await User.create({ name: 'Boss', email: 'boss@test.com', passwordHash: await bcrypt.hash('password123', 10), role: 'admin', emailVerified: true });
    const a = agent();
    expect((await a.post('/api/auth/login').send({ email: 'boss@test.com', password: 'password123' })).status).toBe(200);
    return a;
  }

  test('regular users get 403 on every admin route', async () => {
    const u = await signup('regular@test.com');
    expect((await u.get('/api/admin/stats')).status).toBe(403);
    expect((await u.get('/api/admin/users')).status).toBe(403);
    expect((await u.get('/api/admin/cache')).status).toBe(403);
    expect((await u.post('/api/admin/jobs/reminders')).status).toBe(403);
  });

  test('admin sees aggregated stats (cached), a paginated user list, and can delete a user', async () => {
    const victim = await signup('victim@test.com', 'Vic Tim');
    await rated(victim, 'Victim decision');
    const admin = await adminAgent();

    const stats = await admin.get('/api/admin/stats');
    expect(stats.status).toBe(200);
    expect(stats.headers['x-cache']).toBe('MISS');
    expect(stats.body.stats.totals.users).toBeGreaterThanOrEqual(2);
    expect(stats.body.stats.byCategory.find((c) => c.name === 'career').value).toBeGreaterThanOrEqual(1);
    expect(stats.body.stats.topCriteria.map((c) => c.name)).toEqual(expect.arrayContaining(['cost']));
    expect((await admin.get('/api/admin/stats')).headers['x-cache']).toBe('HIT');
    expect(JSON.stringify(stats.body)).not.toMatch(/Victim decision/); // admins see aggregates, not content

    const users = await admin.get('/api/admin/users?q=victim&limit=5');
    expect(users.body.total).toBe(1);
    expect(users.body.users[0]).toMatchObject({ email: 'victim@test.com', decisions: 1 });
    expect(users.body.users[0].passwordHash).toBeUndefined();

    expect((await admin.get('/api/admin/cache')).body.cache.driver).toBe('memory');
    const id = users.body.users[0]._id;
    expect((await admin.delete(`/api/admin/users/${id}`)).status).toBe(200);
    expect(await Decision.countDocuments({ userId: id })).toBe(0);
    const boss = await User.findOne({ email: 'boss@test.com' });
    expect((await admin.delete(`/api/admin/users/${boss._id}`)).status).toBe(400); // cannot delete yourself
    expect((await admin.delete('/api/admin/users/not-an-id')).status).toBe(404);
  });
});

describe('scheduled jobs', () => {
  test('review reminder emails go to verified users once, then wait out the cooldown', async () => {
    const a = await signup('remind@test.com');
    await User.updateOne({ email: 'remind@test.com' }, { emailVerified: true });
    const d = await rated(a, 'Remind me');
    await a.patch(`/api/decisions/${d._id}/choose`).send({ selectedOptionId: d.options[0]._id, reviewOn: '2020-01-01' });
    sendMail.mockClear();

    const first = await runReviewReminders();
    expect(first).toMatchObject({ users: 1, emails: 1 });
    expect(sendMail.mock.calls[0][0]).toMatchObject({ to: 'remind@test.com' });
    expect(sendMail.mock.calls[0][0].text).toContain('Remind me');
    expect((await runReviewReminders()).emails).toBe(0); // reminded recently
    expect((await runReviewReminders(new Date(Date.now() + 4 * 86400000))).emails).toBe(1); // 4 days later
  });

  test('unverified users and sample decisions are never emailed', async () => {
    const a = await signup('unver@test.com');
    await a.post('/api/decisions/demo');
    sendMail.mockClear();
    expect((await runReviewReminders()).emails).toBe(0);
    expect(sendMail).not.toHaveBeenCalled();
  });

  test('expired reset and verification tokens are cleaned up', async () => {
    await User.create({ name: 'Old', email: 'old@test.com', passwordHash: 'x', resetTokenHash: 'h', resetTokenExpires: new Date(Date.now() - 1000), verifyTokenHash: 'v', verifyTokenExpires: new Date(Date.now() - 1000) });
    expect((await cleanupExpiredTokens()).cleaned).toBeGreaterThanOrEqual(2);
    const u = await User.findOne({ email: 'old@test.com' });
    expect(u.resetTokenHash).toBeUndefined();
  });

  test('admin can trigger the reminder job on demand', async () => {
    await User.create({ name: 'Boss2', email: 'boss2@test.com', passwordHash: await bcrypt.hash('password123', 10), role: 'admin', emailVerified: true });
    const admin = agent();
    await admin.post('/api/auth/login').send({ email: 'boss2@test.com', password: 'password123' });
    const res = await admin.post('/api/admin/jobs/reminders');
    expect(res.status).toBe(200);
    expect(res.body.result).toEqual(expect.objectContaining({ emails: expect.any(Number) }));
  });
});

test('mongoose connection is healthy', () => expect(mongoose.connection.readyState).toBe(1));
