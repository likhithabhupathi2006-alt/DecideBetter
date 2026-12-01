const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
router.get('/', protect, require('../controllers/analyticsController').get);
module.exports = router;
