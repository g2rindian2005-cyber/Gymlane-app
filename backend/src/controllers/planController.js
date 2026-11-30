// Membership plan controller — list, get, create, update, soft-delete.
const prisma = require('../config/prisma');
const { audit } = require('../utils/audit');

const PLAN_TYPES = ['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY', 'PERSONAL_TRAINING'];

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function pageResponse(items, total, page, limit) {
  return { items, total, page, pages: Math.ceil(total / limit) || 1 };
}

function planData(body, { forCreate } = {}) {
  const data = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.type !== undefined) data.type = String(body.type).toUpperCase();
  if (body.durationDays !== undefined) data.durationDays = Number(body.durationDays);
  if (body.price !== undefined) data.price = Number(body.price);
  if (body.discountPct !== undefined) data.discountPct = Number(body.discountPct);
  if (body.features !== undefined) {
    data.features = Array.isArray(body.features) ? JSON.stringify(body.features) : body.features || null;
  }
  if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);
  if (forCreate) {
    if (data.discountPct === undefined) data.discountPct = 0;
    if (data.isActive === undefined) data.isActive = true;
  }
  return data;
}

// GET /api/plans — members (and other non-admins) see active plans only;
// admins see all non-deleted plans.
async function listPlans(req, res, next) {
  try {
    const { type } = req.query;
    const { page, limit, skip } = parsePagination(req);
    const where = { deletedAt: null };
    if (req.user.role !== 'ADMIN') where.isActive = true;
    if (req.query.isActive !== undefined && req.user.role === 'ADMIN') {
      where.isActive = req.query.isActive === 'true';
    }
    if (type) where.type = String(type).toUpperCase();
    const [plans, total] = await Promise.all([
      prisma.membershipPlan.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
      prisma.membershipPlan.count({ where }),
    ]);
    return res.json(pageResponse(plans, total, page, limit));
  } catch (err) {
    return next(err);
  }
}

// GET /api/plans/:id
async function getPlan(req, res, next) {
  try {
    const plan = await prisma.membershipPlan.findFirst({
      where: { id: Number(req.params.id), deletedAt: null },
    });
    if (!plan) return res.status(404).json({ error: 'Plan not found' });
    if (req.user.role !== 'ADMIN' && !plan.isActive) {
      return res.status(404).json({ error: 'Plan not found' });
    }
    return res.json(plan);
  } catch (err) {
    return next(err);
  }
}

// POST /api/plans — Admin only.
async function createPlan(req, res, next) {
  try {
    const { name, type, durationDays, price } = req.body;
    if (!name || !type || durationDays === undefined || price === undefined) {
      return res.status(400).json({ error: 'name, type, durationDays and price are required' });
    }
    if (!PLAN_TYPES.includes(String(type).toUpperCase())) {
      return res.status(400).json({ error: `type must be one of: ${PLAN_TYPES.join(', ')}` });
    }
    if (Number(durationDays) <= 0 || Number(price) < 0) {
      return res.status(400).json({ error: 'durationDays must be > 0 and price must be >= 0' });
    }
    if (req.body.discountPct !== undefined && (Number(req.body.discountPct) < 0 || Number(req.body.discountPct) > 100)) {
      return res.status(400).json({ error: 'discountPct must be between 0 and 100' });
    }
    const plan = await prisma.membershipPlan.create({ data: planData(req.body, { forCreate: true }) });
    await audit(req.user.id, 'CREATE_PLAN', 'membership_plans', plan.id, `Plan ${plan.name} (${plan.type}) created`);
    return res.status(201).json(plan);
  } catch (err) {
    return next(err);
  }
}

// PUT /api/plans/:id — Admin only.
async function updatePlan(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.membershipPlan.findFirst({ where: { id, deletedAt: null } });
    if (!existing) return res.status(404).json({ error: 'Plan not found' });
    if (req.body.type !== undefined && !PLAN_TYPES.includes(String(req.body.type).toUpperCase())) {
      return res.status(400).json({ error: `type must be one of: ${PLAN_TYPES.join(', ')}` });
    }
    if (req.body.discountPct !== undefined && (Number(req.body.discountPct) < 0 || Number(req.body.discountPct) > 100)) {
      return res.status(400).json({ error: 'discountPct must be between 0 and 100' });
    }
    const plan = await prisma.membershipPlan.update({ where: { id }, data: planData(req.body) });
    await audit(req.user.id, 'UPDATE_PLAN', 'membership_plans', id, `Plan ${plan.name} updated`);
    return res.json(plan);
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/plans/:id — Admin only; soft-delete (deactivate + deletedAt).
async function deletePlan(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.membershipPlan.findFirst({ where: { id, deletedAt: null } });
    if (!existing) return res.status(404).json({ error: 'Plan not found' });
    const plan = await prisma.membershipPlan.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });
    await audit(req.user.id, 'DELETE_PLAN', 'membership_plans', id, `Plan ${plan.name} soft-deleted`);
    return res.json({ message: 'Plan deleted', plan });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listPlans, getPlan, createPlan, updatePlan, deletePlan };
