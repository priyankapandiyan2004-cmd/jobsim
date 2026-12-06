const router = require('express').Router();
const c = require('../controllers/aptitudeController');
const { protect } = require('../middleware/authMiddleware');
router.get('/questions', protect, c.getQuestions);
router.post('/submit', protect, c.submit);
module.exports = router;
