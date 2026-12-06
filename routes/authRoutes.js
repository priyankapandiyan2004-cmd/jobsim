const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const c = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: Number(process.env.AUTH_RATE_LIMIT || 30), standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts. Please wait a few minutes and try again.' } });

router.post('/register', authLimiter, c.register);
router.post('/login', authLimiter, c.login);
router.get('/profile', protect, c.getProfile);
router.put('/profile', protect, c.updateProfile);
module.exports = router;
