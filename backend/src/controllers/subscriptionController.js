// Subscription controller — list, get, create, renew, cancel.
const prisma = require('../config/prisma');
const { audit } = require('../utils/audit');

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function pageResponse(items, total, page, limit) {
  return { items, total, page, pages: Math.ceil(total / limit) || 1 };
}

const SUB_INCLUDE = {
  plan: true,
  member: { include: { user: { select: { id: true, email: true, fullName: true, phone: true } } } },
};

// price - discount, rounded to 2 decimals. discountPct comes from the plan.
function priceAfterDiscount(plan) {
  const price = Number(plan.price);
  const pct = Number(plan.discountPct || 0);
  const discount = Math.round(price * (pct / 100) * 100) / 100;
  return { discountApplied: discount, pricePaid: Math.round((price - discount) * 100) / 100 };
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + Number(days));
  return d;
}

// Member's own Member id (null when the caller has no member profile).
async function ownMemberId(req) {
  if (req.profile?.member) return req.profile.member.id;
  const member = await prisma.member.findUnique({ where: { userId: req.user.id } });
  return member ? member.id : null;
}

// GET /api/subscriptions — filter by memberId / status; members see only their own.
async function listSubscriptions(req, res, next) {
  try {
    const { memberId, status } = req.query;
    const { page, limit, skip } = parsePagination(req);
    const where = {};
    if (status) where.status = String(status).toUpperCase();
    if (req.user.role === 'MEMBER') {
      const mine = await ownMemberId(req);
      if (!mine) return res.json(pageResponse([], 0, page, limit));
      where.memberId = mine;
    } else if (memberId) {
      where.memberId = Number(memberId);
    }
    const [subscriptions, total] = await Promise.all([
      prisma.subscription.findMany({ where, include: SUB_INCLUDE, orderBy: { createdAt: 'desc' }, skip, take: limit }),
      prisma.subscription.count({ where }),
    ]);
    return res.json(pageResponse(subscriptions, total, page, limit));
  } catch (err) {
    return next(err);
  }
}

// GET /api/subscriptions/:id — members may only view their own.
async function getSubscription(req, res, next) {
  try {
    const subscription = await prisma.subscription.findUnique({
      where: { id: Number(req.params.id) },
      include: SUB_INCLUDE,
    });
    if (!subscription) return res.status(404).json({ error: 'Subscription not found' });
    if (req.user.role === 'MEMBER') {
      const mine = await ownMemberId(req);
      if (subscription.memberId !== mine) {
        return res.status(403).json({ error: 'Forbidden: not your subscription' });
      }
    }
    return res.json(subscription);
  } catch (err) {
    return next(err);
  }
}

// POST /api/subscriptions — Admin/Receptionist.
// startDate defaults to now; endDate = start + plan.durationDays;
// pricePaid = plan.price - discount.
async function createSubscription(req, res, next) {
  try {
    const { memberId, planId, startDate } = req.body;
    if (!memberId || !planId) {
      return res.status(400).json({ error: 'memberId and planId are required' });
    }
    const member = await prisma.member.findFirst({ where: { id: Number(memberId), deletedAt: null } });
    if (!member) return res.status(404).json({ error: 'Member not found' });
    const plan = await prisma.membershipPlan.findFirst({
      where: { id: Number(planId), deletedAt: null },
    });
    if (!plan) return res.status(404).json({ error: 'Plan not found' });
    if (!plan.isActive) return res.status(400).json({ error: 'Plan is not active' });

    const start = startDate ? new Date(startDate) : new Date();
    if (Number.isNaN(start.getTime())) {
      return res.status(400).json({ error: 'startDate is not a valid date' });
    }
    const { discountApplied, pricePaid } = priceAfterDiscount(plan);
    const subscription = await prisma.subscription.create({
      data: {
        memberId: member.id,
        planId: plan.id,
        startDate: start,
        endDate: addDays(start, plan.durationDays),
        status: 'ACTIVE',
        pricePaid,
        discountApplied,
      },
      include: SUB_INCLUDE,
    });
    await audit(req.user.id, 'CREATE_SUBSCRIPTION', 'subscriptions', subscription.id, `Subscription for member ${member.membershipId} on plan ${plan.name}`);
    return res.status(201).json(subscription);
  } catch (err) {
    return next(err);
  }
}

// POST /api/subscriptions/:id/renew — Admin/Receptionist.
// Creates a new Subscription linked via renewalOfId to the old one.
// The new period starts at the old endDate when it is still in the
// future, otherwise now. The old subscription is marked EXPIRED when
// its endDate has already passed.
async function renewSubscription(req, res, next) {
  try {
    const id = Number(req.params.id);
    const old = await prisma.subscription.findUnique({
      where: { id },
      include: { plan: true, member: true },
    });
    if (!old) return res.status(404).json({ error: 'Subscription not found' });
    if (old.status === 'CANCELLED') {
      return res.status(400).json({ error: 'Cannot renew a cancelled subscription' });
    }
    const plan = await prisma.membershipPlan.findFirst({
      where: { id: old.planId, deletedAt: null },
    });
    if (!plan) return res.status(400).json({ error: 'Original plan no longer exists' });
    if (!plan.isActive) return res.status(400).json({ error: 'Original plan is not active' });

    const now = new Date();
    const start = req.body?.startDate
      ? new Date(req.body.startDate)
      : (new Date(old.endDate) > now ? new Date(old.endDate) : now);
    if (Number.isNaN(start.getTime())) {
      return res.status(400).json({ error: 'startDate is not a valid date' });
    }
    const { discountApplied, pricePaid } = priceAfterDiscount(plan);
    const renewed = await prisma.subscription.create({
      data: {
        memberId: old.memberId,
        planId: plan.id,
        startDate: start,
        endDate: addDays(start, plan.durationDays),
        status: 'ACTIVE',
        pricePaid,
        discountApplied,
        renewalOfId: old.id,
      },
      include: SUB_INCLUDE,
    });

    if (new Date(old.endDate) <= now) {
      await prisma.subscription.update({ where: { id: old.id }, data: { status: 'EXPIRED' } });
    }
    await audit(req.user.id, 'RENEW_SUBSCRIPTION', 'subscriptions', renewed.id, `Subscription ${old.id} renewed as ${renewed.id}`);
    return res.status(201).json(renewed);
  } catch (err) {
    return next(err);
  }
}

// POST /api/subscriptions/:id/cancel — Admin/Receptionist.
async function cancelSubscription(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.subscription.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Subscription not found' });
    if (existing.status === 'CANCELLED') {
      return res.status(400).json({ error: 'Subscription is already cancelled' });
    }
    if (existing.status === 'EXPIRED') {
      return res.status(400).json({ error: 'Subscription is already expired' });
    }
    const subscription = await prisma.subscription.update({
      where: { id },
      data: { status: 'CANCELLED' },
      include: SUB_INCLUDE,
    });
    await audit(req.user.id, 'CANCEL_SUBSCRIPTION', 'subscriptions', id, `Subscription ${id} cancelled`);
    return res.json(subscription);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listSubscriptions,
  getSubscription,
  createSubscription,
  renewSubscription,
  cancelSubscription,
};
