// Auth + ID helpers.
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

function signToken(user, roleName) {
  return jwt.sign(
    { id: user.id, email: user.email, role: roleName, fullName: user.fullName },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

async function hashPassword(plain) {
  return bcrypt.hash(plain, 10);
}

async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

// Unique membership ID: GYM-2026-0001 (sequential per year).
async function nextMembershipId(prisma) {
  const year = new Date().getFullYear();
  const prefix = `GYM-${year}-`;
  const last = await prisma.member.findFirst({
    where: { membershipId: { startsWith: prefix } },
    orderBy: { membershipId: 'desc' },
  });
  const seq = last ? parseInt(last.membershipId.slice(prefix.length), 10) + 1 : 1;
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

// Server-signed QR token: HMAC(memberId + random) — never raw member data.
// The QR encodes only this token; the backend resolves it to a member.
function newQrToken() {
  return crypto.randomBytes(24).toString('hex');
}

function qrTokenSignature(token) {
  return crypto
    .createHmac('sha256', process.env.QR_SECRET || 'dev-qr-secret')
    .update(token)
    .digest('hex');
}

module.exports = {
  signToken,
  hashPassword,
  verifyPassword,
  nextMembershipId,
  newQrToken,
  qrTokenSignature,
};
