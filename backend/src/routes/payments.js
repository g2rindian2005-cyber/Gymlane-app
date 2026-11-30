// Payment routes.
const express = require('express');
const {
  listPayments, getPayment, createPayment, recordRefund, getMemberPayments,
} = require('../controllers/paymentController');
const { auth, authorize, loadProfile } = require('../middleware/auth');

const router = express.Router();

router.use(auth);

// Member's own payment history (must come before /:id).
router.get('/mine', authorize('MEMBER'), loadProfile, getMemberPayments);
// Staff lookup of a member's payments.
router.get('/member/:memberId', authorize('ADMIN', 'RECEPTIONIST'), getMemberPayments);

router.get('/', authorize('ADMIN', 'RECEPTIONIST'), listPayments);
router.get('/:id', authorize('ADMIN', 'RECEPTIONIST'), getPayment);
router.post('/', authorize('ADMIN', 'RECEPTIONIST'), createPayment);
router.post('/:id/refund', authorize('ADMIN', 'RECEPTIONIST'), recordRefund);

module.exports = router;
