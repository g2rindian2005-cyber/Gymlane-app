// Workout controller — workout plans + workout logs.
const prisma = require('../config/prisma');
const { audit } = require('../utils/audit');

function pagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function pages(total, limit) {
  return Math.ceil(total / limit);
}

// Resolve the trainer row for the caller (TRAINER role) or a body-supplied
// trainerId (ADMIN). Returns null when no trainer applies.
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

async function resolveMember(req) {
  return req.profile?.member
    || (await prisma.member.findUnique({ where: { userId: req.user.id } }));
}

const PLAN_INCLUDE = {
  trainer: { include: { user: { select: { id: true, fullName: true, email: true } } } },
  exercises: { orderBy: { order: 'asc' } },
  _count: { select: { exercises: true, logs: true } },
};

// GET /api/workouts — list plans (filter trainerId, level, goal).
async function listWorkoutPlans(req, res, next) {
  try {
    const { trainerId, level, goal, isActive } = req.query;
    const { page, limit, skip } = pagination(req);
    const where = {};
    if (trainerId) where.trainerId = Number(trainerId);
    if (level) where.level = level.toUpperCase();
    if (goal) where.goal = { contains: goal };
    where.isActive = isActive === undefined ? true : isActive === 'true';
    const [items, total] = await Promise.all([
      prisma.workoutPlan.findMany({ where, include: PLAN_INCLUDE, orderBy: { createdAt: 'desc' }, skip, take: limit }),
      prisma.workoutPlan.count({ where }),
    ]);
    return res.json({ items, total, page, pages: pages(total, limit) });
  } catch (err) {
    return next(err);
  }
}

// GET /api/workouts/:id — plan with exercises ordered by `order`.
async function getWorkoutPlan(req, res, next) {
  try {
    const plan = await prisma.workoutPlan.findUnique({
      where: { id: Number(req.params.id) },
      include: PLAN_INCLUDE,
    });
    if (!plan) return res.status(404).json({ error: 'Workout plan not found' });
    return res.json(plan);
  } catch (err) {
    return next(err);
  }
}

function validateExercises(exercises) {
  if (exercises === undefined) return null;
  if (!Array.isArray(exercises)) return 'exercises must be an array';
  for (const e of exercises) {
    if (!e || !e.name) return 'each exercise requires a name';
  }
  return null;
}

function exerciseData(exercises) {
  return (exercises || []).map((e, i) => ({
    name: e.name,
    muscleGroup: e.muscleGroup || null,
    sets: e.sets != null ? Number(e.sets) : null,
    reps: e.reps != null ? Number(e.reps) : null,
    durationSec: e.durationSec != null ? Number(e.durationSec) : null,
    restSec: e.restSec != null ? Number(e.restSec) : null,
    order: e.order != null ? Number(e.order) : i,
    notes: e.notes || null,
  }));
}

// POST /api/workouts — Trainer/Admin creates a plan with exercises.
async function createWorkoutPlan(req, res, next) {
  try {
    const { title, description, level, goal, durationWeeks, exercises } = req.body;
    if (!title) return res.status(400).json({ error: 'title is required' });
    const exError = validateExercises(exercises);
    if (exError) return res.status(400).json({ error: exError });

    const trainer = await resolveTrainer(req);
    if (req.user.role === 'TRAINER' && !trainer) {
      return res.status(404).json({ error: 'Trainer profile not found' });
    }
    if (req.body?.trainerId && !trainer) {
      return res.status(404).json({ error: 'Trainer not found' });
    }

    const plan = await prisma.workoutPlan.create({
      data: {
        title,
        description: description || null,
        trainerId: trainer ? trainer.id : null,
        level: level ? String(level).toUpperCase() : null,
        goal: goal || null,
        durationWeeks: durationWeeks != null ? Number(durationWeeks) : null,
        exercises: { create: exerciseData(exercises) },
      },
      include: PLAN_INCLUDE,
    });
    await audit(req.user.id, 'CREATE_WORKOUT_PLAN', 'workout_plans', plan.id, title);
    return res.status(201).json(plan);
  } catch (err) {
    return next(err);
  }
}

// PUT /api/workouts/:id — update plan; if exercises array is supplied it replaces them.
async function updateWorkoutPlan(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.workoutPlan.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Workout plan not found' });
    const { title, description, level, goal, durationWeeks, isActive, exercises } = req.body;
    const exError = validateExercises(exercises);
    if (exError) return res.status(400).json({ error: exError });

    const data = {
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(level !== undefined ? { level: level ? String(level).toUpperCase() : null } : {}),
      ...(goal !== undefined ? { goal } : {}),
      ...(durationWeeks !== undefined ? { durationWeeks: durationWeeks != null ? Number(durationWeeks) : null } : {}),
      ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
    };
    if (req.body?.trainerId !== undefined) {
      const trainer = await prisma.trainer.findUnique({ where: { id: Number(req.body.trainerId) } });
      if (req.body.trainerId && !trainer) return res.status(404).json({ error: 'Trainer not found' });
      data.trainerId = trainer ? trainer.id : null;
    }

    const plan = await prisma.$transaction(async (tx) => {
      if (exercises !== undefined) {
        await tx.workoutExercise.deleteMany({ where: { planId: id } });
        if (exercises.length) {
          await tx.workoutExercise.createMany({
            data: exerciseData(exercises).map((e) => ({ ...e, planId: id })),
          });
        }
      }
      return tx.workoutPlan.update({ where: { id }, data, include: PLAN_INCLUDE });
    });
    await audit(req.user.id, 'UPDATE_WORKOUT_PLAN', 'workout_plans', id, plan.title);
    return res.json(plan);
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/workouts/:id — soft delete (isActive = false).
async function deleteWorkoutPlan(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.workoutPlan.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Workout plan not found' });
    const plan = await prisma.workoutPlan.update({
      where: { id },
      data: { isActive: false },
      include: PLAN_INCLUDE,
    });
    await audit(req.user.id, 'DELETE_WORKOUT_PLAN', 'workout_plans', id, plan.title);
    return res.json({ message: 'Workout plan deactivated', plan });
  } catch (err) {
    return next(err);
  }
}

// POST /api/workouts/log — Member logs one exercise session.
async function logWorkout(req, res, next) {
  try {
    const { planId, exerciseName, setsDone, repsDone, durationSec } = req.body;
    if (!exerciseName) return res.status(400).json({ error: 'exerciseName is required' });
    const member = await resolveMember(req);
    if (!member) return res.status(404).json({ error: 'Member profile not found' });
    if (planId != null) {
      const plan = await prisma.workoutPlan.findUnique({ where: { id: Number(planId) } });
      if (!plan) return res.status(404).json({ error: 'Workout plan not found' });
    }
    const log = await prisma.workoutLog.create({
      data: {
        memberId: member.id,
        planId: planId != null ? Number(planId) : null,
        exerciseName,
        setsDone: setsDone != null ? Number(setsDone) : null,
        repsDone: repsDone != null ? Number(repsDone) : null,
        durationSec: durationSec != null ? Number(durationSec) : null,
      },
      include: { plan: { select: { id: true, title: true } } },
    });
    await audit(req.user.id, 'LOG_WORKOUT', 'workout_logs', log.id, `${exerciseName} (member ${member.membershipId})`);
    return res.status(201).json(log);
  } catch (err) {
    return next(err);
  }
}

// GET /api/workouts/logs/me — member's own logs.
async function getMyWorkoutLogs(req, res, next) {
  try {
    const member = await resolveMember(req);
    if (!member) return res.status(404).json({ error: 'Member profile not found' });
    const { page, limit, skip } = pagination(req);
    const where = { memberId: member.id };
    if (req.query.planId) where.planId = Number(req.query.planId);
    const [items, total] = await Promise.all([
      prisma.workoutLog.findMany({
        where,
        include: { plan: { select: { id: true, title: true } } },
        orderBy: { loggedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.workoutLog.count({ where }),
    ]);
    return res.json({ items, total, page, pages: pages(total, limit) });
  } catch (err) {
    return next(err);
  }
}

// GET /api/workouts/logs/member/:memberId — trainer/admin view of a member's logs.
async function getMemberWorkoutLogs(req, res, next) {
  try {
    const memberId = Number(req.params.memberId);
    const member = await prisma.member.findUnique({ where: { id: memberId } });
    if (!member) return res.status(404).json({ error: 'Member not found' });
    const { page, limit, skip } = pagination(req);
    const where = { memberId };
    if (req.query.planId) where.planId = Number(req.query.planId);
    const [items, total] = await Promise.all([
      prisma.workoutLog.findMany({
        where,
        include: { plan: { select: { id: true, title: true } } },
        orderBy: { loggedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.workoutLog.count({ where }),
    ]);
    return res.json({ items, total, page, pages: pages(total, limit) });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listWorkoutPlans,
  getWorkoutPlan,
  createWorkoutPlan,
  updateWorkoutPlan,
  deleteWorkoutPlan,
  logWorkout,
  getMyWorkoutLogs,
  getMemberWorkoutLogs,
};
