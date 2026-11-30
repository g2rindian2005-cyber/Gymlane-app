// Diet controller — diet plans + meals.
// Creating a plan also notifies the member (Notification row, type WORKOUT).
const prisma = require('../config/prisma');
const { audit } = require('../utils/audit');
const { notify } = require('../services/notify');

const MEAL_TYPES = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];

function pagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function pages(total, limit) {
  return Math.ceil(total / limit);
}

async function resolveTrainer(req) {
  if (req.user.role === 'TRAINER') {
    return req.profile?.trainer
      || (await prisma.trainer.findUnique({ where: { userId: req.user.id } }));
  }
  if (req.body?.trainerId) {
    return prisma.trainer.findUnique({ where: { id: Number(req.body.trainerId) } });
  }
  return null;
}

async function resolveOwnMember(req) {
  return req.profile?.member
    || (await prisma.member.findUnique({ where: { userId: req.user.id } }));
}

const PLAN_INCLUDE = {
  member: {
    select: {
      id: true, membershipId: true, status: true,
      user: { select: { id: true, fullName: true, email: true } },
    },
  },
  trainer: { include: { user: { select: { id: true, fullName: true, email: true } } } },
  meals: { orderBy: { id: 'asc' } },
};

function validateMeals(meals) {
  if (meals === undefined) return null;
  if (!Array.isArray(meals)) return 'meals must be an array';
  for (const m of meals) {
    if (!m || !m.mealType || !m.name) return 'each meal requires mealType and name';
    if (!MEAL_TYPES.includes(String(m.mealType).toUpperCase())) {
      return `mealType must be one of ${MEAL_TYPES.join(', ')}`;
    }
  }
  return null;
}

function mealData(meals) {
  return (meals || []).map((m) => ({
    mealType: String(m.mealType).toUpperCase(),
    name: m.name,
    // items is stored as a JSON string (schema: String?).
    items: m.items == null ? null : (typeof m.items === 'string' ? m.items : JSON.stringify(m.items)),
    calories: m.calories != null ? Number(m.calories) : null,
  }));
}

// GET /api/diet — list plans (filter memberId). Members see only their own.
async function listDietPlans(req, res, next) {
  try {
    const { memberId, isActive } = req.query;
    const { page, limit, skip } = pagination(req);
    const where = {};
    if (req.user.role === 'MEMBER') {
      const own = await resolveOwnMember(req);
      if (!own) return res.status(404).json({ error: 'Member profile not found' });
      where.memberId = own.id;
    } else if (memberId) {
      where.memberId = Number(memberId);
    }
    where.isActive = isActive === undefined ? true : isActive === 'true';
    const [items, total] = await Promise.all([
      prisma.dietPlan.findMany({ where, include: PLAN_INCLUDE, orderBy: { createdAt: 'desc' }, skip, take: limit }),
      prisma.dietPlan.count({ where }),
    ]);
    return res.json({ items, total, page, pages: pages(total, limit) });
  } catch (err) {
    return next(err);
  }
}

// GET /api/diet/:id — plan with meals. Members may only view their own.
async function getDietPlan(req, res, next) {
  try {
    const plan = await prisma.dietPlan.findUnique({
      where: { id: Number(req.params.id) },
      include: PLAN_INCLUDE,
    });
    if (!plan) return res.status(404).json({ error: 'Diet plan not found' });
    if (req.user.role === 'MEMBER') {
      const own = await resolveOwnMember(req);
      if (!own || own.id !== plan.memberId) {
        return res.status(403).json({ error: 'Forbidden: not your diet plan' });
      }
    }
    return res.json(plan);
  } catch (err) {
    return next(err);
  }
}

// POST /api/diet — Trainer/Admin assigns a plan to a member + notifies them.
async function createDietPlan(req, res, next) {
  try {
    const { memberId, title, goal, dailyCalories, notes, meals } = req.body;
    if (!memberId) return res.status(400).json({ error: 'memberId is required' });
    if (!title) return res.status(400).json({ error: 'title is required' });
    const mealError = validateMeals(meals);
    if (mealError) return res.status(400).json({ error: mealError });

    const member = await prisma.member.findUnique({ where: { id: Number(memberId) } });
    if (!member) return res.status(404).json({ error: 'Member not found' });

    const trainer = await resolveTrainer(req);
    if (req.user.role === 'TRAINER' && !trainer) {
      return res.status(404).json({ error: 'Trainer profile not found' });
    }
    if (req.body?.trainerId && !trainer) {
      return res.status(404).json({ error: 'Trainer not found' });
    }

    const plan = await prisma.dietPlan.create({
      data: {
        memberId: member.id,
        trainerId: trainer ? trainer.id : null,
        title,
        goal: goal || null,
        dailyCalories: dailyCalories != null ? Number(dailyCalories) : null,
        notes: notes || null,
        meals: { create: mealData(meals) },
      },
      include: PLAN_INCLUDE,
    });

    // Notify the member (best-effort: never fail the plan creation if notify fails).
    // notify() creates the Notification row AND pushes it live over Socket.IO.
    try {
      await notify(member.userId, {
        type: 'WORKOUT',
        title: 'New diet plan',
        message: `A new diet plan "${title}" has been assigned to you.`,
      });
    } catch (notifyErr) {
      console.error('[diet] diet-plan notification failed:', notifyErr.message);
    }
    await audit(req.user.id, 'CREATE_DIET_PLAN', 'diet_plans', plan.id, `${title} for member ${member.membershipId}`);
    return res.status(201).json(plan);
  } catch (err) {
    return next(err);
  }
}

// PUT /api/diet/:id — update plan; if meals array is supplied it replaces them.
async function updateDietPlan(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.dietPlan.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Diet plan not found' });
    const { title, goal, dailyCalories, notes, isActive, meals } = req.body;
    const mealError = validateMeals(meals);
    if (mealError) return res.status(400).json({ error: mealError });

    const data = {
      ...(title !== undefined ? { title } : {}),
      ...(goal !== undefined ? { goal } : {}),
      ...(dailyCalories !== undefined ? { dailyCalories: dailyCalories != null ? Number(dailyCalories) : null } : {}),
      ...(notes !== undefined ? { notes } : {}),
      ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
    };
    if (req.body?.trainerId !== undefined) {
      const trainer = await prisma.trainer.findUnique({ where: { id: Number(req.body.trainerId) } });
      if (req.body.trainerId && !trainer) return res.status(404).json({ error: 'Trainer not found' });
      data.trainerId = trainer ? trainer.id : null;
    }

    const plan = await prisma.$transaction(async (tx) => {
      if (meals !== undefined) {
        await tx.dietMeal.deleteMany({ where: { planId: id } });
        if (meals.length) {
          await tx.dietMeal.createMany({
            data: mealData(meals).map((m) => ({ ...m, planId: id })),
          });
        }
      }
      return tx.dietPlan.update({ where: { id }, data, include: PLAN_INCLUDE });
    });
    await audit(req.user.id, 'UPDATE_DIET_PLAN', 'diet_plans', id, plan.title);
    return res.json(plan);
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/diet/:id — soft delete (isActive = false).
async function deleteDietPlan(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.dietPlan.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Diet plan not found' });
    const plan = await prisma.dietPlan.update({
      where: { id },
      data: { isActive: false },
      include: PLAN_INCLUDE,
    });
    await audit(req.user.id, 'DELETE_DIET_PLAN', 'diet_plans', id, plan.title);
    return res.json({ message: 'Diet plan deactivated', plan });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listDietPlans, getDietPlan, createDietPlan, updateDietPlan, deleteDietPlan };
