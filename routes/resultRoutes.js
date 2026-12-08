const router = require('express').Router();
const c = require('../controllers/resultController');
const { protect } = require('../middleware/authMiddleware');
router.get('/history', protect, c.history);
router.get('/practice-history', protect, c.practiceHistory);
router.get('/final', protect, c.final);   // must stay above '/:id'
router.get('/:id', protect, c.getOne);
module.exports = router;
