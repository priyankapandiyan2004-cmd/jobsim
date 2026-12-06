const router = require('express').Router();
const c = require('../controllers/dashboardController');
const { protect } = require('../middleware/authMiddleware');
router.get('/stats', protect, c.stats);
router.get('/activity', protect, c.activity);
module.exports = router;
