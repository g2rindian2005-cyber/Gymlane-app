// Fitness progress routes.
// Mounted by the parent as /api/progress (index.js wiring).
const express = require('express');
const {
  logProgress,
  getMyProgress,
  getMemberProgress,
  getProgressSummary,
} = require('../controllers/progressController');
const { auth, authorize, loadProfile } = require('../middleware/auth');

const router = express.Router();

router.use(auth);

// Member self-service (defined before /member/:memberId).
router.post('/', authorize('MEMBER'), loadProfile, logProgress);
router.get('/me', authorize('MEMBER'), loadProfile, getMyProgress);
router.get('/summary', authorize('MEMBER'), loadProfile, getProgressSummary);

// Trainer/Admin view of a member's progress.
router.get('/member/:memberId', authorize('TRAINER', 'ADMIN'), getMemberProgress);

module.exports = router;
