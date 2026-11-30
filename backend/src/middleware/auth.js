// JWT + RBAC middleware.
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload; // { id, email, role, fullName }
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
