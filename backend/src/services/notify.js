// Notification service — create a DB notification and push it live
// over Socket.IO to the user's room (user:<id>) when available.
const prisma = require('../config/prisma');

let io = null;
function setIo(ioInstance) {
  io = ioInstance;
}

async function notify(userId, { type, title, message }) {
  const n = await prisma.notification.create({
    data: { userId, type, title, message },
  });
  if (io) io.to(`user:${userId}`).emit('notification', n);
  return n;
}

// Notify all admins (used for system events like monthly reports).
async function notifyAdmins({ type, title, message }) {
  const admins = await prisma.user.findMany({
    where: { role: { name: 'ADMIN' }, isActive: true },
    select: { id: true },
  });
  const out = [];
  for (const a of admins) out.push(await notify(a.id, { type, title, message }));
  return out;
}

module.exports = { notify, notifyAdmins, setIo };
