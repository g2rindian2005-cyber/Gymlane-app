// Attendance controller — QR check-in / check-out + history.
//
// QR payloads carry ONLY the opaque member.qrToken (see services/qr.js).
// checkIn/checkOut resolve the token against the DB and verify the
// member is ACTIVE with an ACTIVE subscription (endDate >= today)
// before recording anything.
const prisma = require('../config/prisma');
const { getMemberQrDataUrl } = require('../services/qr');
const { audit } = require('../utils/audit');
const { notify } = require('../services/notify');

function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function pagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

// Accept a bare token or the QR JSON payload {"t": "<token>"}.
function parseToken(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      return parsed.t || null;
    } catch {
      return null;
    }
  }
  return trimmed;
}

// Resolve a member by QR token OR by Membership ID (e.g. GYM-2026-0005).
// The input may be a bare token, a QR JSON payload {"t": "..."} (already
// parsed by parseToken), or a Membership ID (case-insensitive). QR token is
// tried first; Membership ID is the fallback so reception can check in a
// member without a working camera (e.g. on plain HTTP, where browsers block
// camera access).
async function findMemberByIdentifier(token) {
  const byToken = await prisma.member.findUnique({
    where: { qrToken: token },
    include: { user: { select: { id: true, fullName: true, email: true } } },
  });
  if (byToken) return byToken;
  return prisma.member.findUnique({
    where: { membershipId: token.toUpperCase() },
    include: { user: { select: { id: true, fullName: true, email: true } } },
  });
}

const MEMBER_INCLUDE = {
  include: {
    member: {
      select: {
        id: true,
        membershipId: true,
        status: true,
        user: { select: { id: true, fullName: true, email: true } },
      },
    },
  },
};

function toAttendanceJson(a) {
  return {
    id: a.id,
    memberId: a.memberId,
    membershipId: a.member?.membershipId || null,
    memberName: a.member?.user?.fullName || null,
    memberEmail: a.member?.user?.email || null,
    checkInAt: a.checkInAt,
    checkOutAt: a.checkOutAt,
    source: a.source,
    createdAt: a.createdAt,
  };
}

// GET /api/attendance/my-qr — member's own QR card.
async function getMyQr(req, res, next) {
  try {
    const member = req.profile?.member
      || (await prisma.member.findUnique({ where: { userId: req.user.id } }));
    if (!member) return res.status(404).json({ error: 'Member profile not found' });
    const qrDataUrl = await getMemberQrDataUrl(member);
    return res.json({ qrDataUrl, membershipId: member.membershipId });
  } catch (err) {
    return next(err);
  }
}

// POST /api/attendance/check-in — body { token }.
async function checkIn(req, res, next) {
  try {
    const token = parseToken(req.body?.token);
    if (!token) return res.status(400).json({ error: 'token is required' });

    const member = await findMemberByIdentifier(token);
    if (!member) return res.status(404).json({ error: 'Invalid QR token or Membership ID' });
    if (member.status !== 'ACTIVE') {
      return res.status(403).json({ error: `Membership is ${member.status.toLowerCase()}, check-in not allowed` });
    }
    const subscription = await prisma.subscription.findFirst({
      where: {
        memberId: member.id,
        status: 'ACTIVE',
        endDate: { gte: startOfDay() },
      },
      orderBy: { endDate: 'desc' },
    });
    if (!subscription) {
      return res.status(403).json({ error: 'No active subscription — membership expired or not active' });
    }

    // Duplicate prevention: already checked in today without checkout.
    const open = await prisma.attendance.findFirst({
      where: {
        memberId: member.id,
        checkInAt: { gte: startOfDay(), lte: endOfDay() },
        checkOutAt: null,
      },
      orderBy: { checkInAt: 'desc' },
    });
    if (open) {
      return res.status(409).json({ error: 'Member already checked in today', attendanceId: open.id, checkInAt: open.checkInAt });
    }

    const attendance = await prisma.attendance.create({
      data: { memberId: member.id, checkInAt: new Date(), source: 'QR' },
    });
    await audit(req.user.id, 'ATTENDANCE_CHECK_IN', 'attendance', attendance.id, `${member.membershipId} checked in`);
    // Notify the member (best-effort: never fail the check-in if notify fails).
    try {
      const time = attendance.checkInAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      await notify(member.user.id, { type: 'SESSION', title: 'Checked in', message: `You checked in at ${time}. Enjoy your workout!` });
    } catch (notifyErr) {
      console.error('[attendance] check-in notification failed:', notifyErr.message);
    }
    return res.status(201).json({
      id: attendance.id,
      memberName: member.user.fullName,
      membershipId: member.membershipId,
      memberId: member.id,
      checkInAt: attendance.checkInAt,
      source: attendance.source,
    });
  } catch (err) {
    return next(err);
  }
}

// POST /api/attendance/check-out — body { token }.
async function checkOut(req, res, next) {
  try {
    const token = parseToken(req.body?.token);
    if (!token) return res.status(400).json({ error: 'token is required' });

    const member = await findMemberByIdentifier(token);
    if (!member) return res.status(404).json({ error: 'Invalid QR token or Membership ID' });

    const open = await prisma.attendance.findFirst({
      where: {
        memberId: member.id,
        checkInAt: { gte: startOfDay(), lte: endOfDay() },
        checkOutAt: null,
      },
      orderBy: { checkInAt: 'desc' },
    });
    if (!open) {
      return res.status(404).json({ error: 'No open check-in found for today' });
    }

    const attendance = await prisma.attendance.update({
      where: { id: open.id },
      data: { checkOutAt: new Date() },
    });
    await audit(req.user.id, 'ATTENDANCE_CHECK_OUT', 'attendance', attendance.id, `${member.membershipId} checked out`);
    return res.json({
      id: attendance.id,
      memberName: member.user.fullName,
      membershipId: member.membershipId,
      memberId: member.id,
      checkInAt: attendance.checkInAt,
      checkOutAt: attendance.checkOutAt,
      source: attendance.source,
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/attendance — Admin/Receptionist list (filter memberId, date YYYY-MM-DD).
async function listAttendance(req, res, next) {
  try {
    const { memberId, date } = req.query;
    const { page, limit, skip } = pagination(req);
    const where = {};
    if (memberId) where.memberId = Number(memberId);
    if (date) {
      const d = new Date(`${date}T00:00:00`);
      if (Number.isNaN(d.getTime())) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
      where.checkInAt = { gte: startOfDay(d), lte: endOfDay(d) };
    }
    const [rows, total] = await Promise.all([
      prisma.attendance.findMany({ where, ...MEMBER_INCLUDE, orderBy: { checkInAt: 'desc' }, skip, take: limit }),
      prisma.attendance.count({ where }),
    ]);
    return res.json({ items: rows.map(toAttendanceJson), total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    return next(err);
  }
}

// GET /api/attendance/today — Admin/Receptionist: today's records with member info.
async function getTodayAttendance(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req);
    const where = { checkInAt: { gte: startOfDay(), lte: endOfDay() } };
    const [rows, total] = await Promise.all([
      prisma.attendance.findMany({ where, ...MEMBER_INCLUDE, orderBy: { checkInAt: 'desc' }, skip, take: limit }),
      prisma.attendance.count({ where }),
    ]);
    return res.json({
      items: rows.map(toAttendanceJson),
      total,
      page,
      pages: Math.ceil(total / limit),
      date: startOfDay().toISOString().slice(0, 10),
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/attendance/me — member's own history.
async function getMemberAttendance(req, res, next) {
  try {
    const member = req.profile?.member
      || (await prisma.member.findUnique({ where: { userId: req.user.id } }));
    if (!member) return res.status(404).json({ error: 'Member profile not found' });
    const { page, limit, skip } = pagination(req);
    const where = { memberId: member.id };
    const [rows, total] = await Promise.all([
      prisma.attendance.findMany({ where, ...MEMBER_INCLUDE, orderBy: { checkInAt: 'desc' }, skip, take: limit }),
      prisma.attendance.count({ where }),
    ]);
    return res.json({ items: rows.map(toAttendanceJson), total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getMyQr, checkIn, checkOut, listAttendance, getTodayAttendance, getMemberAttendance };
