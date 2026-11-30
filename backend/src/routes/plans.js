// Membership plan routes.
const express = require('express');
const {
  listPlans,
  getPlan,
  createPlan,
  updatePlan,
  deletePlan,
} = require('../controllers/planController');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(auth);

// Any authenticated user can list / view plans (members see active only —
// enforced in the controller); only Admins manage them.
router.get('/', listPlans);
router.get('/:id', getPlan);
router.post('/', authorize('ADMIN'), createPlan);
router.put('/:id', authorize('ADMIN'), updatePlan);
router.delete('/:id', authorize('ADMIN'), deletePlan);

module.exports = router;
