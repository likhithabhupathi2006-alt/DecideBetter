const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const { reportCreate } = require('../validation/schemas');
const c = require('../controllers/reportController');

router.get('/public/:token', c.publicView); // no login needed
router.use(protect);
router.route('/').get(c.list).post(validate(reportCreate), c.create);
router.delete('/:id', c.remove);

module.exports = router;
