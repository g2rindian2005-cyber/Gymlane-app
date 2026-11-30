// JWT + RBAC middleware — AWS Cognito.
//
// The app authenticates with Cognito now (see frontend/src/api/cognito.js).
// The frontend sends the Cognito ID token as the Bearer token. This
// middleware verifies it (RS256) against the pool's JWKS, then resolves
// the DB User by the token email and links/creates the DB record so every
// existing controller keeps working unchanged.
//
// Role: the Cognito groups (cognito:groups) win when present; otherwise
// the DB user's role; otherwise MEMBER. The DB is the source of truth for
// profiles (member/trainer/receptionist) and data; Cognito is the source
// of truth for authentication (a disabled Cognito user gets no token).
// Note: the legacy DB isActive flag is NOT checked here — Cognito's
// Enabled/Disabled status is the gate now, so migrated users (some of
// whom have isActive=false in the DB) are not locked out.
const { CognitoJwtVerifier } = require('aws-jwt-verify');
const prisma = require('../config/prisma');
const { nextMembershipId, newQrToken } = require('../utils/auth');

const USER_POOL_ID = process.env.COGNITO_USER_POOL_ID || 'us-east-1_U9RlxiPTG';
const CLIENT_ID = process.env.COGNITO_CLIENT_ID || '1khub7gmslt5skjlarcm4bo511';

const verifier = CognitoJwtVerifier.create({
  userPoolId: USER_POOL_ID,
  clientId: CLIENT_ID,
  tokenUse: 'id',
});

// Cognito group name -> DB role name.
const GROUP_TO_ROLE = {
  Admin: 'ADMIN',
  Member: 'MEMBER',
  Trainer: 'TRAINER',
  Receptionist: 'RECEPTIONIST',
};

// Precedence when a user is in several groups (matches the pool).
const ROLE_PRECEDENCE = ['ADMIN', 'MEMBER', 'TRAINER', 'RECEPTIONIST'];

function roleFromGroups(groups) {
  if (!Array.isArray(groups) || groups.length === 0) return null;
  const roles = groups.map((g) => GROUP_TO_ROLE[g]).filter(Boolean);
  if (roles.length === 0) return null;
  roles.sort((a, b) => ROLE_PRECEDENCE.indexOf(a) - ROLE_PRECEDENCE.indexOf(b));
  return roles[0];
}

// Find the DB user by email, or create one (MEMBER + Member profile) for
// a brand-new Cognito sign-up. Links the Cognito sub on the DB record.
async function resolveDbUser(payload) {
  const email = (payload.email || '').toLowerCase();
  const sub = payload.sub || null;
  if (!email) return null;

  let user = await prisma.user.findUnique({
    where: { email },
    include: { role: true, member: true, trainer: true, receptionist: true },
  });

  const groupRole = roleFromGroups(payload['cognito:groups']);

  if (user) {
    // Link the Cognito sub if it is not stored yet.
    if (sub && user.cognitoSub !== sub) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { cognitoSub: sub, lastLoginAt: new Date() },
        include: { role: true, member: true, trainer: true, receptionist: true },
      });
    } else {
      // Touch lastLoginAt (best-effort, ignore failures).
      prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }).catch(() => {});
    }
    return { user, groupRole };
  }

  // Brand-new Cognito sign-up: create the DB user + member profile.
  const roleRec = await prisma.role.findUnique({ where: { name: 'MEMBER' } });
  if (!roleRec) return null;
  const fullName = payload.name || payload['custom:fullName'] || email.split('@')[0];
  const phone = payload.phone_number || null;
  user = await prisma.user.create({
    data: {
      email,
      passwordHash: null, // Cognito owns the password now.
      cognitoSub: sub,
      fullName,
      phone,
      roleId: roleRec.id,
      lastLoginAt: new Date(),
    },
    include: { role: true, member: true, trainer: true, receptionist: true },
  });
  const membershipId = await nextMembershipId(prisma);
  await prisma.member.create({
    data: {
      userId: user.id,
      membershipId,
      qrToken: newQrToken(),
      status: 'ACTIVE',
    },
  });
  user = await prisma.user.findUnique({
    where: { id: user.id },
    include: { role: true, member: true, trainer: true, receptionist: true },
  });
  return { user, groupRole };
}

async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const payload = await verifier.verify(token);
    const resolved = await resolveDbUser(payload);
    if (!resolved || !resolved.user) {
      return res.status(401).json({ error: 'User not found' });
    }
    const { user, groupRole } = resolved;
    // Role: Cognito group wins; else the DB role; else MEMBER.
    const role = groupRole || user.role?.name || 'MEMBER';
    req.user = {
      id: user.id,
      email: user.email,
      role,
      fullName: user.fullName,
      cognitoSub: payload.sub || null,
      groups: payload['cognito:groups'] || [],
    };
    req.cognito = payload;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Role-based access control. Usage: authorize('ADMIN', 'RECEPTIONIST')
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role' });
    }
    return next();
  };
}

// Load the full user + role + profile (member/trainer/receptionist) for
// routes that need profile data (e.g. member self-service).
async function loadProfile(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { role: true, member: true, trainer: true, receptionist: true },
    });
    if (!user) return res.status(401).json({ error: 'User not found' });
    req.profile = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { auth, authorize, loadProfile };
