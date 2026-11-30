// Member controller — list, get, create, update, soft-delete + self-service.
const prisma = require('../config/prisma');
const { hashPassword, nextMembershipId, newQrToken } = require('../utils/auth');
const { audit } = require('../utils/audit');
const { sendMail } = require('../services/email');
const { notifyAdmins } = require('../services/notify');

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function pageResponse(items, total, page, limit) {
  return { items, total, page, pages: Math.ceil(total / limit) || 1 };
}

const MEMBER_INCLUDE = {
  user: { select: { id: true, email: true, fullName: true, phone: true, isActive: true, createdAt: true } },
  subscriptions: { include: { plan: true }, orderBy: { createdAt: 'desc' } },
  payments: { orderBy: { createdAt: 'desc' } },
};

// Fields a member (or staff) may set on the Member profile row.
function memberProfileData(body) {
  const data = {};
  if (body.dateOfBirth !== undefined) data.dateOfBirth = body.dateOfBirth ? new Date(body.dateOfBirth) : null;
  if (body.gender !== undefined) data.gender = body.gender || null;
  if (body.address !== undefined) data.address = body.address || null;
  if (body.emergencyName !== undefined) data.emergencyName = body.emergencyName || null;
  if (body.emergencyPhone !== undefined) data.emergencyPhone = body.emergencyPhone || null;
  if (body.heightCm !== undefined) data.heightCm = body.heightCm === null ? null : Number(body.heightCm);
  if (body.weightKg !== undefined) data.weightKg = body.weightKg === null ? null : Number(body.weightKg);
  if (body.fitnessGoal !== undefined) data.fitnessGoal = body.fitnessGoal || null;
  if (body.status !== undefined) data.status = String(body.status).toUpperCase();
  return data;
}

// GET /api/members — search by name/membershipId, filter by status, paginated.
async function listMembers(req, res, next) {
  try {
    const { search, status } = req.query;
    const { page, limit, skip } = parsePagination(req);
    const where = { deletedAt: null };
    if (status) where.status = String(status).toUpperCase();
    if (search) {
      where.OR = [
        { membershipId: { contains: search } },
        { user: { fullName: { contains: search } } },
      ];
    }
    const [members, total] = await Promise.all([
      prisma.member.findMany({ where, include: { user: MEMBER_INCLUDE.user }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
      prisma.member.count({ where }),
    ]);
    return res.json(pageResponse(members, total, page, limit));
  } catch (err) {
    return next(err);
  }
}

// GET /api/members/:id — member + user + subscriptions + payments.
async function getMember(req, res, next) {
  try {
    const member = await prisma.member.findFirst({
      where: { id: Number(req.params.id), deletedAt: null },
      include: MEMBER_INCLUDE,
    });
    if (!member) return res.status(404).json({ error: 'Member not found' });
    return res.json(member);
  } catch (err) {
    return next(err);
  }
}

// GET /api/members/membership/:membershipId
async function getMemberByMembershipId(req, res, next) {
  try {
    const member = await prisma.member.findFirst({
      where: { membershipId: req.params.membershipId, deletedAt: null },
      include: MEMBER_INCLUDE,
    });
    if (!member) return res.status(404).json({ error: 'Member not found' });
    return res.json(member);
  } catch (err) {
    return next(err);
  }
}

// POST /api/members — Admin/Receptionist creates a User (MEMBER) + Member.
async function createMember(req, res, next) {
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

    const role = await prisma.role.findUnique({ where: { name: 'MEMBER' } });
    if (!role) return res.status(500).json({ error: 'MEMBER role not seeded' });

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        fullName,
        phone: phone || null,
        roleId: role.id,
      },
    });

    const membershipId = await nextMembershipId(prisma);
    const member = await prisma.member.create({
      data: {
        userId: user.id,
        membershipId,
        qrToken: newQrToken(),
        status: 'ACTIVE',
        ...memberProfileData(req.body),
        // Staff may set status explicitly; default stays ACTIVE.
        status: req.body.status ? String(req.body.status).toUpperCase() : 'ACTIVE',
      },
      include: MEMBER_INCLUDE,
    });

    await audit(req.user.id, 'CREATE_MEMBER', 'members', member.id, `Member ${membershipId} created for ${email}`);

    // Notify all admins (best-effort: never fail the member creation if notify fails).
    try {
      await notifyAdmins({ type: 'SYSTEM', title: 'New member joined', message: `${fullName} (${membershipId}) joined the gym.` });
    } catch (notifyErr) {
      console.error('[member] new-member notification failed:', notifyErr.message);
    }

    sendMail({
      to: email,
      subject: `Welcome to Gymlane — your membership ID is ${membershipId}`,
      text: `Hi ${fullName},\n\nWelcome to Gymlane! Your membership ID is ${membershipId}.\nYour digital membership card and QR code are available in the member panel.\n\n— Team Gymlane`,
      html: `<p>Hi ${fullName},</p><p>Welcome to Gymlane! Your membership ID is <b>${membershipId}</b>.</p><p>Your digital membership card and QR code are available in the member panel.</p><p>— Team Gymlane</p>`,
    }).catch((e) => console.error('[email] welcome failed:', e.message));

    return res.status(201).json(member);
  } catch (err) {
    return next(err);
  }
}

// PUT /api/members/:id — edit member + linked user details.
async function updateMember(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.member.findFirst({ where: { id, deletedAt: null } });
    if (!existing) return res.status(404).json({ error: 'Member not found' });

    const userData = {};
    if (req.body.fullName !== undefined) userData.fullName = req.body.fullName;
    if (req.body.phone !== undefined) userData.phone = req.body.phone;
    if (Object.keys(userData).length) {
      await prisma.user.update({ where: { id: existing.userId }, data: userData });
    }

    const member = await prisma.member.update({
      where: { id },
      data: memberProfileData(req.body),
      include: MEMBER_INCLUDE,
    });
    await audit(req.user.id, 'UPDATE_MEMBER', 'members', id, `Member ${member.membershipId} updated`);
    return res.json(member);
  } catch (err) {
    return next(err);
  }
}

// DELETE /api/members/:id — soft-delete (user deactivated + deletedAt stamp).
async function deleteMember(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.member.findFirst({ where: { id, deletedAt: null } });
    if (!existing) return res.status(404).json({ error: 'Member not found' });
    const member = await prisma.member.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'INACTIVE' },
      include: MEMBER_INCLUDE,
    });
    await prisma.user.update({ where: { id: existing.userId }, data: { isActive: false } });
    await audit(req.user.id, 'DELETE_MEMBER', 'members', id, `Member ${member.membershipId} soft-deleted`);
    return res.json({ message: 'Member deleted', member });
  } catch (err) {
    return next(err);
  }
}

// GET /api/members/me/profile — the logged-in member's own profile.
async function getMyProfile(req, res, next) {
  try {
    if (!req.profile || !req.profile.member) {
      return res.status(404).json({ error: 'Member profile not found' });
    }
    const member = await prisma.member.findFirst({
      where: { id: req.profile.member.id, deletedAt: null },
      include: MEMBER_INCLUDE,
    });
    if (!member) return res.status(404).json({ error: 'Member profile not found' });
    return res.json(member);
  } catch (err) {
    return next(err);
  }
}

// PUT /api/members/me/profile — member edits own details (not status/membershipId).
async function updateMyProfile(req, res, next) {
  try {
    if (!req.profile || !req.profile.member) {
      return res.status(404).json({ error: 'Member profile not found' });
    }
    const id = req.profile.member.id;
    const userData = {};
    if (req.body.fullName !== undefined) userData.fullName = req.body.fullName;
    if (req.body.phone !== undefined) userData.phone = req.body.phone;
    if (Object.keys(userData).length) {
      await prisma.user.update({ where: { id: req.profile.member.userId }, data: userData });
    }
    const data = memberProfileData(req.body);
    delete data.status; // members cannot change their own status
    const member = await prisma.member.update({
      where: { id },
      data,
      include: MEMBER_INCLUDE,
    });
    await audit(req.user.id, 'UPDATE_MY_PROFILE', 'members', id, `Member ${member.membershipId} updated own profile`);
    return res.json(member);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listMembers,
  getMember,
  getMemberByMembershipId,
  createMember,
  updateMember,
  deleteMember,
  getMyProfile,
  updateMyProfile,
};
