// validate(schema) checks req.body (or req.query) with Zod. Bad input gets a 400 before any controller code runs,
// and unknown fields are stripped so controllers only ever see whitelisted data.
module.exports = (schema, where = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[where] ?? {});
  if (!result.success) {
    const errors = [...new Set(result.error.issues.map((i) => i.message))];
    return res.status(400).json({ message: errors[0], errors });
  }
  req[where] = result.data;
  next();
};
