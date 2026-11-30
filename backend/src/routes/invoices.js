// Invoice routes.
const express = require('express');
const {
  listInvoices, getInvoice, downloadInvoice, voidInvoice,
} = require('../controllers/invoiceController');
const { auth, authorize, loadProfile } = require('../middleware/auth');

const router = express.Router();

router.use(auth, loadProfile);

// Staff list all; members are scoped to their own invoices inside the controller.
router.get('/', listInvoices);
// PDF download (must come before /:id).
router.get('/:id/pdf', downloadInvoice);
router.get('/:id', getInvoice);
router.post('/:id/void', authorize('ADMIN'), voidInvoice);

module.exports = router;
