// Notification controller — list, mark read, unread count.
const prisma = require('../config/prisma');

// GET /api/notifications — own notifications, newest first.
async function listNotifications(req, res, next) {
  try {
    const { page = 1, limit = 20, unreadOnly } = req.query;
    const where = { userId: req.user.id };
    if (unreadOnly === 'true') where.isRead = false;
    const skip = (Number(page) - 1) * Number(limit);
    const [items, total, unread] = await Promise.all([
      prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: Number(limit) }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId: req.user.id, isRead: false } }),
    ]);
    return res.json({ items, total, unread, page: Number(page), pages: Math.ceil(total / Number(limit)) });
  } catch (err) {
    return next(err);
  }
}

// POST /api/notifications/:id/read
async function markRead(req, res, next) {
  try {
    const n = await prisma.notification.findFirst({
      where: { id: Number(req.params.id), userId: req.user.id },
    });
    if (!n) return res.status(404).json({ error: 'Notification not found' });
    const updated = await prisma.notification.update({
      where: { id: n.id },
      data: { isRead: true },
    });
    return res.json(updated);
  } catch (err) {
    return next(err);
  }
}

// POST /api/notifications/read-all
async function markAllRead(req, res, next) {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true },
    });
    return res.json({ message: 'All notifications marked read' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listNotifications, markRead, markAllRead };
