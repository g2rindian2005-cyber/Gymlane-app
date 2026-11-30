// Auth controller — register, login, me, change password.
const prisma = require('../config/prisma');
const { signToken, hashPassword, verifyPassword, nextMembershipId, newQrToken } = require('../utils/auth');
const { audit } = require('../utils/audit');
const { sendMail } = require('../services/email');

// POST /api/auth/register — public member self-registration.
// Creates a User (MEMBER role) + Member profile with a unique
// membership ID and QR token, then sends a welcome email.
async function register(req, res, next) {
  try {
    const { email, password, fullName, phone, dateOfBirth, gender, address, heightCm, weightKg, fitnessGoal } = req.body;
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
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        gender: gender || null,
        address: address || null,
        heightCm: heightCm ? Number(heightCm) : null,
        weightKg: weightKg ? Number(weightKg) : null,
        fitnessGoal: fitnessGoal || null,
        status: 'ACTIVE',
      },
    });

    await audit(user.id, 'REGISTER', 'members', member.id, `Member ${membershipId} registered`);

    // Welcome email (best-effort; logs to console when SMTP is unset).
    sendMail({
      to: email,
      subject: `Welcome to Gymlane — your membership ID is ${membershipId}`,
      text: `Hi ${fullName},\n\nWelcome to Gymlane! Your membership ID is ${membershipId}.\nYour digital membership card and QR code are available in the member panel.\n\n— Team Gymlane`,
      html: `<p>Hi ${fullName},</p><p>Welcome to Gymlane! Your membership ID is <b>${membershipId}</b>.</p><p>Your digital membership card and QR code are available in the member panel.</p><p>— Team Gymlane</p>`,
    }).catch((e) => console.error('[email] welcome failed:', e.message));

    const token = signToken(user, 'MEMBER');
    return res.status(201).json({
      token,
      user: { id: user.id, email: user.email, fullName: user.fullName, role: 'MEMBER' },
      member: { id: member.id, membershipId: member.membershipId, status: member.status },
    });
  } catch (err) {
    return next(err);
  }
}

// POST /api/auth/login
async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }
    const user = await prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });
    if (!user || !user.isActive || user.deletedAt) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = signToken(user, user.role.name);
    return res.json({
      token,
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role.name },
    });
  } catch (err) {
    return next(err);
  }
}

// GET /api/auth/me — current user + profile.
async function me(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { role: true, member: true, trainer: true, receptionist: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role.name,
      member: user.member,
      trainer: user.trainer,
      receptionist: user.receptionist,
    });
  } catch (err) {
    return next(err);
  }
}

// POST /api/auth/change-password
async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'currentPassword and a newPassword (min 6 chars) are required' });
    }
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const ok = await verifyPassword(currentPassword, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Current password is incorrect' });
    await prisma.user.update({
      where: { id: req.user.id },
      data: { passwordHash: await hashPassword(newPassword) },
    });
    return res.json({ message: 'Password changed' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { register, login, me, changePassword };
