// Auth controller — Cognito.
//
// The app authenticates with AWS Cognito now (see
// frontend/src/api/cognito.js and backend/src/middleware/auth.js).
// Sign-up / sign-in / email verification (OTP) / forgot-password all run
// through Cognito directly from the frontend; there is no custom
// register/login anymore, and no custom change-password endpoint —
// password reset is Cognito's forgot-password flow. This controller only
// serves GET /api/auth/me, which returns the Cognito-derived user plus
// their DB profile (the auth middleware resolves/links the DB user by
// email and auto-creates the DB User + Member record on first sign-in).
const prisma = require('../config/prisma');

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
      role: req.user.role || user.role.name,
      member: user.member,
      trainer: user.trainer,
      receptionist: user.receptionist,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { me };
