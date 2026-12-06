const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const c = require('../controllers/codingController');
const { protect } = require('../middleware/authMiddleware');

const codeLimiter = rateLimit({ windowMs: 60 * 1000, limit: Number(process.env.CODE_RATE_LIMIT || 20), standardHeaders: true, legacyHeaders: false, message: { message: 'Too many code runs. Wait a minute and try again.' } });

router.get('/problems', protect, c.listProblems);
router.get('/problems/:id', protect, c.getProblem);
router.get('/submissions', protect, c.submissions);
router.post('/run', protect, codeLimiter, c.run);
router.post('/submit', protect, codeLimiter, c.submit);
router.post('/finish', protect, c.finish);
module.exports = router;
