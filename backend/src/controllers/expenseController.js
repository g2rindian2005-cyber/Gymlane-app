// Expense controller — CRUD + monthly finance summary.
const prisma = require('../config/prisma');
const { audit } = require('../utils/audit');

const EXPENSE_CATEGORIES = ['RENT', 'SALARY', 'EQUIPMENT', 'UTILITIES', 'OTHER'];

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function pageShape(items, total, page, limit) {
  return { items, total, page, pages: Math.ceil(total / limit) || 1 };
}

function dateRangeFilter(from, to) {
  if (!from && !to) return undefined;
  const range = {};
  if (from) {
    const d = new Date(from);
    if (!Number.isNaN(d.getTime())) range.gte = d;
  }
  if (to) {
    const d = new Date(to);
    if (!Number.isNaN(d.getTime())) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) d.setHours(23, 59, 59, 999);
      range.lte = d;
    }
  }
  return Object.keys(range).length ? range : undefined;
}

// GET /api/expenses — filter category, date range; pagination.
async function listExpenses(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req);
    const { category, from, to } = req.query;
    const where = {};
    if (category) where.category = String(category).toUpperCase();
    const spentOn = dateRangeFilter(from, to);
    if (spentOn) where.spentOn = spentOn;

    const [expenses, total] = await Promise.all([
      prisma.expense.findMany({ where, orderBy: { spentOn: 'desc' }, skip, take: limit }),
      prisma.expense.count({ where }),
    ]);
    return res.json(pageShape(expenses, total, page, limit));
  } catch (err) {
    return next(err);
  }
}

// GET /api/expenses/:id
async function getExpense(req, res, next) {
  try {
    const expense = await prisma.expense.findUnique({ where: { id: Number(req.params.id) } });
    if (!expense) return res.status(404).json({ error: 'Expense not found' });
    return res.json(expense);
  } catch (err) {
    return next(err);
  }
}

// POST /api/expenses — Admin only.
async function createExpense(req, res, next) {
  try {
    const { category, description, amount, spentOn, recordedBy } = req.body;
    if (!category || amount === undefined) {
      return res.status(400).json({ error: 'category and amount are required' });
    }
    const categoryUpper = String(category).toUpperCase();
    if (!EXPENSE_CATEGORIES.includes(categoryUpper)) {
      return res.status(400).json({ error: `category must be one of: ${EXPENSE_CATEGORIES.join(', ')}` });
    }
    const amountNum = Number(amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }
    let spentOnDate = new Date();
    if (spentOn) {
      spentOnDate = new Date(spentOn);
      if (Number.isNaN(spentOnDate.getTime())) {
        return res.status(400).json({ error: 'spentOn must be a valid date' });
      }
    }

    const expense = await prisma.expense.create({
      data: {
        category: categoryUpper,
        description: description || null,
        amount: amountNum,
        spentOn: spentOnDate,
        recordedBy: recordedBy || (req.user && (req.user.fullName || req.user.email)) || null,
      },
    });
    await audit(req.user && req.user.id, 'CREATE_EXPENSE', 'expenses', expense.id,
      `${categoryUpper} ${amountNum.toFixed(2)}${description ? ` — ${description}` : ''}`);
    return res.status(201).json(expense);
  } catch (err) {
    return next(err);
  }
}

// PUT /api/expenses/:id — Admin only.
async function updateExpense(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Expense not found' });

    const { category, description, amount, spentOn, recordedBy } = req.body;
    const data = {};
    if (category !== undefined) {
      const categoryUpper = String(category).toUpperCase();
      if (!EXPENSE_CATEGORIES.includes(categoryUpper)) {
        return res.status(400).json({ error: `category must be one of: ${EXPENSE_CATEGORIES.join(', ')}` });
      }
      data.category = categoryUpper;
    }
    if (description !== undefined) data.description = description || null;
    if (amount !== undefined) {
      const amountNum = Number(amount);
      if (!Number.isFinite(amountNum) || amountNum <= 0) {
        return res.status(400).json({ error: 'amount must be a positive number' });
      }
      data.amount = amountNum;
    }
    if (spentOn !== undefined) {
      const d = new Date(spentOn);
      if (Number.isNaN(d.getTime())) return res.status(400).json({ error: 'spentOn must be a valid date' });
      data.spentOn = d;
    }
    if (recordedBy !== undefined) data.recordedBy = recordedBy || null;

    const expense = await prisma.expense.update({ where: { id }, data });
    await audit(req.user && req.user.id, 'UPDATE_EXPENSE', 'expenses', id, expense.category);
    return res.json(expense);
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/expenses/:id — Admin only, hard delete.
async function deleteExpense(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Expense not found' });
    await prisma.expense.delete({ where: { id } });
    await audit(req.user && req.user.id, 'DELETE_EXPENSE', 'expenses', id,
      `${existing.category} ${Number(existing.amount).toFixed(2)}`);
    return res.json({ message: 'Expense deleted' });
  } catch (err) {
    return next(err);
  }
}

// GET /api/expenses/summary?month=YYYY-MM — Admin only.
// totalRevenue (completed payments in month), totalExpenses, profit, counts.
async function getFinanceSummary(req, res, next) {
  try {
    let { month } = req.query;
    if (!month) {
      const now = new Date();
      month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ error: 'month must be in YYYY-MM format' });
    }
    const [year, monthNum] = month.split('-').map(Number);
    if (monthNum < 1 || monthNum > 12) {
      return res.status(400).json({ error: 'month must be in YYYY-MM format' });
    }
    const start = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, monthNum, 1, 0, 0, 0, 0));

    const [revenueAgg, expenseAgg, paymentCount, expenseCount] = await Promise.all([
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: { status: 'COMPLETED', createdAt: { gte: start, lt: end } },
      }),
      prisma.expense.aggregate({
        _sum: { amount: true },
        where: { spentOn: { gte: start, lt: end } },
      }),
      prisma.payment.count({
        where: { status: 'COMPLETED', createdAt: { gte: start, lt: end } },
      }),
      prisma.expense.count({ where: { spentOn: { gte: start, lt: end } } }),
    ]);

    const totalRevenue = Number(revenueAgg._sum.amount || 0);
    const totalExpenses = Number(expenseAgg._sum.amount || 0);
    return res.json({
      month,
      totalRevenue,
      totalExpenses,
      profit: totalRevenue - totalExpenses,
      paymentCount,
      expenseCount,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listExpenses, getExpense, createExpense, updateExpense, deleteExpense, getFinanceSummary };
