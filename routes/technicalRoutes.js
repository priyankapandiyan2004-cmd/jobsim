const router = require('express').Router();
const c = require('../controllers/technicalController');
const { protect } = require('../middleware/authMiddleware');
router.get('/questions', protect, c.getQuestions);
router.post('/evaluate', protect, c.evaluate);
router.post('/submit', protect, c.submit);
module.exports = router;
