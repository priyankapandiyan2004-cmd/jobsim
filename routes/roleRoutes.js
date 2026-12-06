const router = require('express').Router();
const { getRoles, getQuestions } = require('../controllers/assessmentController');
const protect = require('../middleware/authMiddleware');

router.get('/roles', getRoles);
router.get('/questions/:role', protect, getQuestions);

module.exports = router;
