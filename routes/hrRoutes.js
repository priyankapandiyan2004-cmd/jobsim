const router = require('express').Router();
const c = require('../controllers/hrController');
const { protect } = require('../middleware/authMiddleware');
router.get('/questions', protect, c.getQuestions);
router.post('/submit', protect, c.submit);
module.exports = router;
