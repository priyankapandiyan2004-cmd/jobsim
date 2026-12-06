const router = require('express').Router();
const { submit, history, getById } = require('../controllers/assessmentController');
const protect = require('../middleware/authMiddleware');

router.use(protect);
router.post('/submit', submit);
router.get('/history', history); // must stay above "/:id"
router.get('/:id', getById);

module.exports = router;
