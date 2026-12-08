const router = require('express').Router();
const c = require('../controllers/dashboardController');
const { protect } = require('../middleware/authMiddleware');
router.get('/stats', protect, c.stats);
router.get('/activity', protect, c.activity);
router.get('/performance', protect, c.performance);
module.exports = router;
