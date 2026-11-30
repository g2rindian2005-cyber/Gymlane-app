// Trainer controller — list, get, create, update, soft-delete, assignments.
const prisma = require('../config/prisma');
const { hashPassword } = require('../utils/auth');
const { audit } = require('../utils/audit');

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function pageResponse(items, total, page, limit) {
  return { items, total, page, pages: Math.ceil(total / limit) || 1 };
}

const TRAINER_USER_SELECT = {
  id: true, email: true, fullName: true, phone: true, isActive: true, createdAt: true,
};

function trainerProfileData(body) {
  const data = {};
  if (body.specialization !== undefined) data.specialization = body.specialization || null;
  if (body.experienceYears !== undefined) {
    data.experienceYears = body.experienceYears === null ? null : Number(body.experienceYears);
  }
  if (body.certifications !== undefined) {
    data.certifications = Array.isArray(body.certifications)
      ? JSON.stringify(body.certifications)
      : body.certifications || null;
  }
  if (body.bio !== undefined) data.bio = body.bio || null;
  if (body.hourlyRate !== undefined) {
    data.hourlyRate = body.hourlyRate === null ? null : Number(body.hourlyRate);
  }
  if (body.isAvailable !== undefined) data.isAvailable = Boolean(body.isAvailable);
  return data;
}

function trainerInclude() {
  return {
    user: { select: TRAINER_USER_SELECT },
    trainerAssignments: {
      where: { isActive: true },
      include: { member: { include: { user: { select: TRAINER_USER_SELECT } } } },
    },
  };
}

// GET /api/trainers — search by name, filter by specialization / availability.
async function listTrainers(req, res, next) {
  try {
    const { search, specialization, isAvailable } = req.query;
    const { page, limit, skip } = parsePagination(req);
    const where = { deletedAt: null };
    if (specialization) where.specialization = { contains: specialization };
    if (isAvailable !== undefined) where.isAvailable = isAvailable === 'true';
    if (search) where.user = { fullName: { contains: search } };
    const [trainers, total] = await Promise.all([
      prisma.trainer.findMany({
        where,
        include: { user: { select: TRAINER_USER_SELECT } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.trainer.count({ where }),
    ]);
    return res.json(pageResponse(trainers, total, page, limit));
  } catch (err) {
    return next(err);
  }
}

// GET /api/trainers/:id
async function getTrainer(req, res, next) {
  try {
    const id = Number(req.params.id);
    // Trainers may only view their own profile.
    if (req.user.role === 'TRAINER' && req.profile?.trainer?.id !== id) {
      return res.status(403).json({ error: 'Forbidden: you can only view your own profile' });
    }
    const trainer = await prisma.trainer.findFirst({
      where: { id, deletedAt: null },
      include: trainerInclude(),
    });
    if (!trainer) return res.status(404).json({ error: 'Trainer not found' });
    return res.json(trainer);
  } catch (err) {
    return next(err);
  }
}

// POST /api/trainers — Admin creates a User (TRAINER) + Trainer profile.
async function createTrainer(req, res, next) {
  try {
    const { email, password, fullName, phone } = req.body;
    if (!email || !password || !fullName) {
      return res.status(400).json({ error: 'email, password and fullName are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const role = await prisma.role.findUnique({ where: { name: 'TRAINER' } });
    if (!role) return res.status(500).json({ error: 'TRAINER role not seeded' });

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        fullName,
        phone: phone || null,
        roleId: role.id,
      },
    });
    const trainer = await prisma.trainer.create({
      data: { userId: user.id, ...trainerProfileData(req.body) },
      include: { user: { select: TRAINER_USER_SELECT } },
    });
    await audit(req.user.id, 'CREATE_TRAINER', 'trainers', trainer.id, `Trainer ${email} created`);
    return res.status(201).json(trainer);
  } catch (err) {
    return next(err);
  }
}

// PUT /api/trainers/:id
async function updateTrainer(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.trainer.findFirst({ where: { id, deletedAt: null } });
    if (!existing) return res.status(404).json({ error: 'Trainer not found' });

    const userData = {};
    if (req.body.fullName !== undefined) userData.fullName = req.body.fullName;
    if (req.body.phone !== undefined) userData.phone = req.body.phone;
    if (Object.keys(userData).length) {
      await prisma.user.update({ where: { id: existing.userId }, data: userData });
    }

    const trainer = await prisma.trainer.update({
      where: { id },
      data: trainerProfileData(req.body),
      include: trainerInclude(),
    });
    await audit(req.user.id, 'UPDATE_TRAINER', 'trainers', id, `Trainer ${id} updated`);
    return res.json(trainer);
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/trainers/:id — soft-delete (user deactivated + deletedAt stamp).
async function deleteTrainer(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.trainer.findFirst({ where: { id, deletedAt: null } });
    if (!existing) return res.status(404).json({ error: 'Trainer not found' });
    const trainer = await prisma.trainer.update({
      where: { id },
      data: { deletedAt: new Date(), isAvailable: false },
      include: { user: { select: TRAINER_USER_SELECT } },
    });
    await prisma.user.update({ where: { id: existing.userId }, data: { isActive: false } });
    await audit(req.user.id, 'DELETE_TRAINER', 'trainers', id, `Trainer ${id} soft-deleted`);
    return res.json({ message: 'Trainer deleted', trainer });
  } catch (err) {
    return next(err);
  }
}

// GET /api/trainers/:id/members — members assigned to this trainer.
async function getTrainerMembers(req, res, next) {
  try {
    const trainerId = Number(req.params.id);
    const trainer = await prisma.trainer.findFirst({ where: { id: trainerId, deletedAt: null } });
    if (!trainer) return res.status(404).json({ error: 'Trainer not found' });
    // Trainers may only view their own members.
    if (req.user.role === 'TRAINER' && req.profile?.trainer?.id !== trainerId) {
      return res.status(403).json({ error: 'Forbidden: you can only view your own members' });
    }
    const { page, limit, skip } = parsePagination(req);
    const where = { trainerId, isActive: true, member: { deletedAt: null } };
    const [assignments, total] = await Promise.all([
      prisma.trainerAssignment.findMany({
        where,
        include: { member: { include: { user: { select: TRAINER_USER_SELECT } } } },
        orderBy: { assignedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.trainerAssignment.count({ where }),
    ]);
    return res.json(pageResponse(assignments, total, page, limit));
  } catch (err) {
    return next(err);
  }
}

// POST /api/trainers/:id/assign — assign a member to a trainer.
async function assignMember(req, res, next) {
  try {
    const trainerId = Number(req.params.id || req.body.trainerId);
    const memberId = Number(req.body.memberId);
    if (!trainerId || !memberId) {
      return res.status(400).json({ error: 'trainerId and memberId are required' });
    }
    const trainer = await prisma.trainer.findFirst({ where: { id: trainerId, deletedAt: null } });
    if (!trainer) return res.status(404).json({ error: 'Trainer not found' });
    const member = await prisma.member.findFirst({ where: { id: memberId, deletedAt: null } });
    if (!member) return res.status(404).json({ error: 'Member not found' });

    const existing = await prisma.trainerAssignment.findUnique({
      where: { trainerId_memberId: { trainerId, memberId } },
    });
    if (existing && existing.isActive) {
      return res.status(409).json({ error: 'Member is already assigned to this trainer' });
    }
    let assignment;
    if (existing) {
      assignment = await prisma.trainerAssignment.update({
        where: { id: existing.id },
        data: { isActive: true },
        include: { member: { include: { user: { select: TRAINER_USER_SELECT } } }, trainer: true },
      });
    } else {
      assignment = await prisma.trainerAssignment.create({
        data: { trainerId, memberId },
        include: { member: { include: { user: { select: TRAINER_USER_SELECT } } }, trainer: true },
      });
    }
    await audit(req.user.id, 'ASSIGN_MEMBER', 'trainer_assignments', assignment.id, `Member ${memberId} assigned to trainer ${trainerId}`);
    return res.status(201).json(assignment);
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/trainers/:id/members/:memberId — unassign a member.
async function unassignMember(req, res, next) {
  try {
    const trainerId = Number(req.params.id);
    const memberId = Number(req.params.memberId);
    const assignment = await prisma.trainerAssignment.findFirst({
      where: { trainerId, memberId, isActive: true },
    });
    if (!assignment) return res.status(404).json({ error: 'Assignment not found' });
    await prisma.trainerAssignment.update({ where: { id: assignment.id }, data: { isActive: false } });
    await audit(req.user.id, 'UNASSIGN_MEMBER', 'trainer_assignments', assignment.id, `Member ${memberId} unassigned from trainer ${trainerId}`);
    return res.json({ message: 'Member unassigned' });
  } catch (err) {
    return next(err);
  }
}

// GET /api/trainers/me/profile — the logged-in trainer's own profile.
async function getMyProfile(req, res, next) {
  try {
    if (!req.profile || !req.profile.trainer) {
      return res.status(404).json({ error: 'Trainer profile not found' });
    }
    const trainer = await prisma.trainer.findFirst({
      where: { id: req.profile.trainer.id, deletedAt: null },
      include: trainerInclude(),
    });
    if (!trainer) return res.status(404).json({ error: 'Trainer profile not found' });
    return res.json(trainer);
  } catch (err) {
    return next(err);
  }
}

// GET /api/trainers/me/members — members assigned to the logged-in trainer.
async function getMyMembers(req, res, next) {
  try {
    if (!req.profile || !req.profile.trainer) {
      return res.status(404).json({ error: 'Trainer profile not found' });
    }
    req.params.id = String(req.profile.trainer.id);
    return getTrainerMembers(req, res, next);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listTrainers,
  getTrainer,
  createTrainer,
  updateTrainer,
  deleteTrainer,
  getTrainerMembers,
  assignMember,
  unassignMember,
  getMyProfile,
  getMyMembers,
};
