// Subscription routes.
const express = require('express');
const {
  listSubscriptions,
  getSubscription,
  createSubscription,
  renewSubscription,
  cancelSubscription,
} = require('../controllers/subscriptionController');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(auth);

// Any authenticated user can list/get; members are scoped to their own
// subscriptions inside the controller.
router.get('/', listSubscriptions);
router.get('/:id', getSubscription);

// Admin / Receptionist manage subscriptions.
router.post('/', authorize('ADMIN', 'RECEPTIONIST'), createSubscription);
router.post('/:id/renew', authorize('ADMIN', 'RECEPTIONIST'), renewSubscription);
router.post('/:id/cancel', authorize('ADMIN', 'RECEPTIONIST'), cancelSubscription);

module.exports = router;
