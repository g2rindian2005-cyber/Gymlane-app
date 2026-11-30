// User management (Admin only) — list, create (staff), update, deactivate.
const prisma = require('../config/prisma');
const { hashPassword } = require('../utils/auth');
const { audit } = require('../utils/audit');

const PUBLIC = {
  id: true, email: true, fullName: true, phone: true, isActive: true,
  createdAt: true, lastLoginAt: true,
  role: { select: { id: true, name: true } },
};

// GET /api/users — list users (filter by role, search by name/email).
async function listUsers(req, res, next) {
  try {
    const { role, search, page = 1, limit = 20 } = req.query;
    const where = { deletedAt: null };
    if (role) where.role = { name: role.toUpperCase() };
    if (search) {
      where.OR = [
        { fullName: { contains: search } },
        { email: { contains: search } },
      ];
    }
    const skip = (Number(page) - 1) * Number(limit);
    const [users, total] = await Promise.all([
      prisma.user.findMany({ where, select: PUBLIC, orderBy: { createdAt: 'desc' }, skip, take: Number(limit) }),
      prisma.user.count({ where }),
    ]);
    return res.json({ users, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
  } catch (err) {
    return next(err);
  }
}

// GET /api/users/:id
async function getUser(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: Number(req.params.id) },
      select: { ...PUBLIC, member: true, trainer: true, receptionist: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json(user);
  } catch (err) {
    return next(err);
  }
}

// POST /api/users — Admin creates a staff user (TRAINER / RECEPTIONIST / ADMIN).
async function createUser(req, res, next) {
  try {
    const { email, password, fullName, phone, role } = req.body;
    if (!email || !password || !fullName || !role) {
      return res.status(400).json({ error: 'email, password, fullName and role are required' });
    }
    const roleName = role.toUpperCase();
    if (!['ADMIN', 'TRAINER', 'RECEPTIONIST'].includes(roleName)) {
      return res.status(400).json({ error: 'Staff roles: ADMIN, TRAINER, RECEPTIONIST (members self-register on the login page via Cognito)' });
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ error: 'Email already registered' });
    const roleRec = await prisma.role.findUnique({ where: { name: roleName } });
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        fullName,
        phone: phone || null,
        roleId: roleRec.id,
      },
    });
    // Create the matching profile row.
    if (roleName === 'TRAINER') {
      await prisma.trainer.create({ data: { userId: user.id } });
    } else if (roleName === 'RECEPTIONIST') {
      await prisma.receptionist.create({ data: { userId: user.id } });
    }
    await audit(req.user.id, 'CREATE_USER', 'users', user.id, `${roleName} ${email}`);
    return res.status(201).json({
      id: user.id, email: user.email, fullName: user.fullName, role: roleName,
    });
  } catch (err) {
    return next(err);
  }
}

// PUT /api/users/:id — update name/phone/active.
async function updateUser(req, res, next) {
  try {
    const { fullName, phone, isActive } = req.body;
    const user = await prisma.user.update({
      where: { id: Number(req.params.id) },
      data: {
        ...(fullName !== undefined ? { fullName } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      },
      select: PUBLIC,
    });
    await audit(req.user.id, 'UPDATE_USER', 'users', user.id, user.email);
    return res.json(user);
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/users/:id — soft-delete (deactivate + stamp deletedAt).
async function deleteUser(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (id === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }
    const user = await prisma.user.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
      select: PUBLIC,
    });
    await audit(req.user.id, 'DELETE_USER', 'users', id, user.email);
    return res.json({ message: 'User deactivated', user });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listUsers, getUser, createUser, updateUser, deleteUser };
