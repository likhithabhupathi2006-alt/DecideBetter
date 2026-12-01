const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const s = require('../validation/schemas');
const c = require('../controllers/decisionController');
const demo = require('../controllers/demoController');

router.use(protect); // every decision route is private

router.route('/')
  .get(validate(s.listQuery, 'query'), c.list)
  .post(validate(s.decisionCreate), c.create);
router.get('/due', c.due); // static routes stay above /:id
router.post('/demo', demo.seed);
router.delete('/demo', demo.clear);
router.route('/:id').get(c.getOne).patch(validate(s.decisionUpdate), c.update).delete(c.remove);
router.patch('/:id/choose', validate(s.choose), c.choose);
router.patch('/:id/review', validate(s.review), c.review);

module.exports = router;
