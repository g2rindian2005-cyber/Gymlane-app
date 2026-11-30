// Audit log helper — record who did what.
const prisma = require('../config/prisma');

async function audit(userId, action, entity, entityId, details) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: userId || null,
        action,
        entity: entity || null,
        entityId: entityId || null,
        details: details ? String(details) : null,
      },
    });
  } catch (err) {
    console.error('[audit] failed:', err.message);
  }
}

module.exports = { audit };
