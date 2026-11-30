// Diet routes — diet plans + meals.
// Mounted by the parent as /api/diet (index.js wiring).
const express = require('express');
const {
  listDietPlans,
  getDietPlan,
  createDietPlan,
  updateDietPlan,
  deleteDietPlan,
} = require('../controllers/dietController');
const { auth, authorize, loadProfile } = require('../middleware/auth');

const router = express.Router();

router.use(auth);

router.get('/', loadProfile, listDietPlans);
router.get('/:id', loadProfile, getDietPlan);
router.post('/', authorize('TRAINER', 'ADMIN'), createDietPlan);
router.put('/:id', authorize('TRAINER', 'ADMIN'), updateDietPlan);
router.delete('/:id', authorize('TRAINER', 'ADMIN'), deleteDietPlan);

module.exports = router;
