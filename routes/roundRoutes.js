const router = require('express').Router();
const c = require('../controllers/roundController');
const { protect } = require('../middleware/authMiddleware');
router.get('/', protect, c.listRounds);
router.get('/progress', protect, c.getProgress);
router.put('/:roundId/answers', protect, c.saveAnswers);
router.post('/:roundId/start', protect, c.startRound);
module.exports = router;
