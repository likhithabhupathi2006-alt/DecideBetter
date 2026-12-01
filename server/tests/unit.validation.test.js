const s = require('../validation/schemas');
const validate = require('../middleware/validate');
const { requireRole, csrfGuard } = require('../middleware/roles');

const oid = 'a'.repeat(24);
const msg = (schema, data) => { const r = schema.safeParse(data); return r.success ? null : r.error.issues[0].message; };
const mockRes = () => { const r = {}; r.status = jest.fn(() => r); r.json = jest.fn(() => r); return r; };

describe('auth schemas', () => {
  test('register normalises email and enforces password length', () => {
    expect(s.register.parse({ name: ' Ana ', email: 'ANA@Example.com', password: 'longenough' })).toMatchObject({ name: 'Ana', email: 'ana@example.com' });
    expect(msg(s.register, { name: 'Ana', email: 'nope', password: 'longenough' })).toBe('Enter a valid email address.');
    expect(msg(s.register, { name: 'Ana', email: 'a@b.co', password: 'short' })).toBe('Password must be at least 8 characters.');
    expect(msg(s.register, { email: 'a@b.co', password: 'longenough' })).toBe('Name is required.');
  });
  test('reset needs a token', () => expect(msg(s.reset, { password: 'longenough' })).toBe('This link is missing its token.'));
});

describe('decision schemas', () => {
  const base = { title: 'T', options: [{ name: 'A' }, { name: 'B' }], criteria: [{ name: 'Cost', weight: '40' }] };
  test('create applies defaults and coerces weights', () => {
    const d = s.decisionCreate.parse(base);
    expect(d.category).toBe('other');
    expect(d.criteria[0].weight).toBe(40);
    expect(d.options[0].ratings).toEqual([]);
  });
  test('rejects too few options, bad ratings, and strips unknown fields', () => {
    expect(msg(s.decisionCreate, { ...base, options: [{ name: 'A' }] })).toBe('Add at least two options.');
    expect(msg(s.decisionCreate, { ...base, title: '' })).toBe('Title is required.');
    expect(msg(s.decisionUpdate, { options: [{ name: 'A', ratings: [{ criterionId: oid, score: 11 }] }, { name: 'B' }] })).toBe('Ratings must be between 1 and 10.');
    expect(s.decisionCreate.parse({ ...base, userId: 'hacker', status: 'reviewed' })).not.toHaveProperty('userId');
  });
  test('update allows partial bodies', () => expect(s.decisionUpdate.parse({ title: 'New' })).toEqual({ title: 'New' }));
  test('review requires an outcome and a 1 to 5 rating', () => {
    expect(msg(s.review, { actualOutcome: '' })).toBe('Describe what actually happened.');
    expect(msg(s.review, { actualOutcome: 'ok', rating: 6 })).toBe('Outcome rating must be 1 to 5.');
    expect(msg(s.review, { actualOutcome: 'ok', rating: 4 })).toBeNull();
  });
  test('list query has safe defaults and limits', () => {
    expect(s.listQuery.parse({})).toMatchObject({ page: 1, limit: 9, status: 'all', sort: 'recent' });
    expect(msg(s.listQuery, { limit: '500' })).toBeTruthy();
  });
});

describe('middleware', () => {
  test('validate returns 400 with the first message and replaces the body with clean data', () => {
    const res = mockRes(); const next = jest.fn();
    validate(s.login)({ body: { email: '' } }, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(next).not.toHaveBeenCalled();
    const req = { body: { email: ' A@B.co ', password: 'x', extra: 1 } };
    validate(s.login)(req, mockRes(), next);
    expect(req.body).toEqual({ email: 'a@b.co', password: 'x' });
    expect(next).toHaveBeenCalled();
  });
  test('requireRole blocks other roles with 403', () => {
    const next = jest.fn(); const res = mockRes();
    requireRole('admin')({ user: { role: 'user' } }, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    requireRole('admin')({ user: { role: 'admin' } }, mockRes(), next);
    expect(next).toHaveBeenCalledTimes(1);
  });
  test('csrfGuard lets reads through and blocks writes without the header', () => {
    const next = jest.fn(); const res = mockRes();
    csrfGuard({ method: 'GET', headers: {} }, res, next);
    csrfGuard({ method: 'POST', headers: { 'x-requested-with': 'fetch' } }, res, next);
    expect(next).toHaveBeenCalledTimes(2);
    csrfGuard({ method: 'DELETE', headers: {} }, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
