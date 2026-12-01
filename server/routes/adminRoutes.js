const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');
const { requireRole } = require('../middleware/roles');
const s = require('../validation/schemas');
const c = require('../controllers/adminController');

router.use(protect, requireRole('admin')); // every route here is admin only

router.get('/stats', c.stats);
router.get('/users', validate(s.userQuery, 'query'), c.users);
router.delete('/users/:id', c.deleteUser);
router.get('/cache', c.cacheInfo);
router.post('/jobs/reminders', c.runReminders);

module.exports = router;
