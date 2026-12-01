const { z } = require('zod');

const str = (msg) => z.string({ required_error: msg, invalid_type_error: msg });
const oid = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id.');
const email = str('Enter a valid email address.').trim().toLowerCase().email('Enter a valid email address.');
const password = str('Password must be at least 8 characters.').min(8, 'Password must be at least 8 characters.').max(128, 'Password is too long.');
const CATEGORIES = ['career', 'education', 'personal', 'purchase', 'other'];
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Date is not valid.');

// ---- auth ----
exports.register = z.object({ name: str('Name is required.').trim().min(1, 'Name is required.').max(80), email, password });
exports.login = z.object({ email: str('Email is required.').trim().toLowerCase().min(1, 'Email is required.'), password: str('Password is required.').min(1, 'Password is required.') });
exports.forgot = z.object({ email });
exports.reset = z.object({ token: str('This link is missing its token.').min(1, 'This link is missing its token.'), password });
exports.verify = z.object({ token: str('This link is missing its token.').min(1, 'This link is missing its token.') });

// ---- decisions ----
const lines = z.array(str('Invalid text.').trim().max(300, 'Each pro or con must be under 300 characters.')).max(30).default([]);
const rating = z.object({ criterionId: oid, score: z.number({ invalid_type_error: 'Ratings must be between 1 and 10.' }).min(1, 'Ratings must be between 1 and 10.').max(10, 'Ratings must be between 1 and 10.') });
const option = z.object({
  _id: oid.optional(),
  name: str('Every option needs a name.').trim().min(1, 'Every option needs a name.').max(120, 'Option names must be under 120 characters.'),
  pros: lines, cons: lines,
  ratings: z.array(rating).max(60).default([]),
});
const criterion = z.object({
  _id: oid.optional(),
  name: str('Every criterion needs a name.').trim().min(1, 'Every criterion needs a name.').max(80, 'Criterion names must be under 80 characters.'),
  weight: z.coerce.number({ invalid_type_error: 'Weights must be numbers between 0 and 100.' }).min(0, 'Weights must be numbers between 0 and 100.').max(100, 'Weights must be numbers between 0 and 100.'),
});
const fields = {
  title: str('Title is required.').trim().min(1, 'Title is required.').max(200, 'Title must be under 200 characters.'),
  description: str('Invalid description.').trim().max(2000, 'Description must be under 2000 characters.'),
  category: z.enum(CATEGORIES, { errorMap: () => ({ message: 'Pick a valid category.' }) }),
  options: z.array(option, { required_error: 'Add at least two options.' }).min(2, 'Add at least two options.').max(20, 'Use at most 20 options.'),
  criteria: z.array(criterion, { required_error: 'Add at least one criterion.' }).min(1, 'Add at least one criterion.').max(20, 'Use at most 20 criteria.'),
};
exports.decisionCreate = z.object({ ...fields, description: fields.description.default(''), category: fields.category.default('other') });
exports.decisionUpdate = z.object(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.optional()])));
exports.choose = z.object({
  selectedOptionId: str('Pick one of the options for this decision.').regex(/^[a-f0-9]{24}$/i, 'Pick one of the options for this decision.'),
  reasoning: str('Invalid reasoning.').max(3000).default(''),
  assumptions: z.array(str('Invalid assumption.').max(300)).max(30).default([]),
  reviewOn: z.union([dateStr, z.null(), z.literal('')]).optional(),
});
exports.review = z.object({
  reviewDate: dateStr.optional().or(z.literal('')),
  actualOutcome: str('Describe what actually happened.').trim().min(1, 'Describe what actually happened.').max(3000),
  lessonsLearned: str('Invalid text.').max(3000).default(''),
  rating: z.union([z.number().int('Outcome rating must be 1 to 5.').min(1, 'Outcome rating must be 1 to 5.').max(5, 'Outcome rating must be 1 to 5.'), z.literal(''), z.null()]).optional(),
});
exports.listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(9),
  q: z.string().trim().max(100).default(''),
  status: z.enum(['all', 'draft', 'decided', 'reviewed']).default('all'),
  category: z.enum(['all', ...CATEGORIES]).default('all'),
  sort: z.enum(['recent', 'oldest', 'title']).default('recent'),
});

// ---- reports + admin ----
exports.reportCreate = z.object({ displayName: z.string().trim().max(60).optional(), includeDetails: z.boolean().optional() });
exports.userQuery = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(10), q: z.string().trim().max(100).default('') });
