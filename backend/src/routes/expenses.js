// Expense routes.
const express = require('express');
const {
  listExpenses, getExpense, createExpense, updateExpense, deleteExpense, getFinanceSummary,
} = require('../controllers/expenseController');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(auth);

// Finance summary — Admin only (must come before /:id).
router.get('/summary', authorize('ADMIN'), getFinanceSummary);

router.get('/', authorize('ADMIN', 'RECEPTIONIST'), listExpenses);
router.get('/:id', authorize('ADMIN', 'RECEPTIONIST'), getExpense);
router.post('/', authorize('ADMIN'), createExpense);
router.put('/:id', authorize('ADMIN'), updateExpense);
router.delete('/:id', authorize('ADMIN'), deleteExpense);

module.exports = router;
