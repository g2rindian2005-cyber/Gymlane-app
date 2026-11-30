// Scheduled automation jobs (node-cron).
// - Daily 08:00: membership expiry reminders (7 days, 3 days, today)
//   + auto-mark expired subscriptions.
// - Daily 09:00: inactive-member detection (no attendance in 7 days).
// - Monthly 1st 08:00: monthly revenue / attendance / renewal report.
const cron = require('node-cron');
const prisma = require('../config/prisma');
const { notify, notifyAdmins } = require('../services/notify');
const { sendMail } = require('../services/email');

function daysFromNow(d) {
  return Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

// --- Expiry reminders + auto-expire ---
async function expiryJob() {
  try {
    const subs = await prisma.subscription.findMany({
      where: { status: 'ACTIVE' },
      include: { member: { include: { user: true } }, plan: true },
    });
    for (const sub of subs) {
      const daysLeft = daysFromNow(sub.endDate);
      const { member } = sub;
      if (!member || !member.user) continue;

      if (daysLeft < 0) {
        // Past expiry — mark expired.
        await prisma.subscription.update({ where: { id: sub.id }, data: { status: 'EXPIRED' } });
        await prisma.member.update({ where: { id: member.id }, data: { status: 'EXPIRED' } });
        await notify(member.userId, {
          type: 'EXPIRY_REMINDER',
          title: 'Membership expired',
          message: `Your ${sub.plan.name} membership expired on ${sub.endDate.toDateString()}. Please renew to continue.`,
        });
      } else if (daysLeft === 0 || daysLeft === 3 || daysLeft === 7) {
        const when = daysLeft === 0 ? 'today' : `in ${daysLeft} days`;
        await notify(member.userId, {
          type: 'EXPIRY_REMINDER',
          title: 'Membership expiring soon',
          message: `Your ${sub.plan.name} membership expires ${when} (${sub.endDate.toDateString()}). Renew now to avoid interruption.`,
        });
        if (member.user.email) {
          sendMail({
            to: member.user.email,
            subject: `Your Gymlane membership expires ${when}`,
            text: `Hi ${member.user.fullName},\n\nYour ${sub.plan.name} membership expires ${when} (${sub.endDate.toDateString()}). Please renew at the gym or in the member panel.\n\n— Team Gymlane`,
          }).catch(() => {});
        }
      }
    }
    console.log('[jobs] expiry check done');
  } catch (err) {
    console.error('[jobs] expiry failed:', err.message);
  }
}

// --- Inactive members (no attendance in 7 days) ---
async function inactiveJob() {
  try {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const members = await prisma.member.findMany({
      where: { status: 'ACTIVE', deletedAt: null },
      include: { user: true, attendance: { orderBy: { checkInAt: 'desc' }, take: 1 } },
    });
    const inactive = [];
    for (const m of members) {
      const last = m.attendance[0];
      const lastVisit = last ? last.checkInAt : m.joinedAt;
      if (lastVisit < weekAgo) {
        inactive.push(m);
        await notify(m.userId, {
          type: 'INACTIVE',
          title: 'We miss you at the gym!',
          message: `You have not visited in 7 days. Your trainer is waiting — come back for your next session!`,
        });
      }
    }
    if (inactive.length > 0) {
      await notifyAdmins({
        type: 'SYSTEM',
        title: `${inactive.length} inactive member(s)`,
        message: `${inactive.length} member(s) have not visited in 7 days: ${inactive.map((m) => m.user.fullName).join(', ')}`,
      });
    }
    console.log(`[jobs] inactive check done (${inactive.length} inactive)`);
  } catch (err) {
    console.error('[jobs] inactive failed:', err.message);
  }
}

// --- Monthly report (1st of month) ---
async function monthlyReportJob() {
  try {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 1);
    const [payments, expenses, attendanceCount, expiring] = await Promise.all([
      prisma.payment.aggregate({
        where: { status: 'COMPLETED', createdAt: { gte: start, lt: end } },
        _sum: { amount: true },
        _count: true,
      }),
      prisma.expense.aggregate({
        where: { spentOn: { gte: start, lt: end } },
        _sum: { amount: true },
      }),
      prisma.attendance.count({ where: { checkInAt: { gte: start, lt: end } } }),
      prisma.subscription.count({
        where: { status: 'ACTIVE', endDate: { gte: start, lt: new Date(end.getTime() + 30 * 24 * 60 * 60 * 1000) } },
      }),
    ]);
    const revenue = Number(payments._sum.amount || 0);
    const expenseTotal = Number(expenses._sum.amount || 0);
    const monthName = start.toLocaleString('en', { month: 'long', year: 'numeric' });
    await notifyAdmins({
      type: 'SYSTEM',
      title: `Monthly report — ${monthName}`,
      message: `Revenue: ₹${revenue.toFixed(2)} (${payments._count} payments) · Expenses: ₹${expenseTotal.toFixed(2)} · Profit: ₹${(revenue - expenseTotal).toFixed(2)} · Attendance: ${attendanceCount} check-ins · Renewals due (30d): ${expiring}.`,
    });
    console.log('[jobs] monthly report done');
  } catch (err) {
    console.error('[jobs] monthly report failed:', err.message);
  }
}

function startJobs() {
  // Daily 08:00 — expiry reminders + auto-expire.
  cron.schedule('0 8 * * *', expiryJob, { timezone: 'Asia/Kolkata' });
  // Daily 09:00 — inactive members.
  cron.schedule('0 9 * * *', inactiveJob, { timezone: 'Asia/Kolkata' });
  // 1st of month 08:00 — monthly report.
  cron.schedule('0 8 1 * *', monthlyReportJob, { timezone: 'Asia/Kolkata' });
  console.log('[jobs] scheduled (expiry 08:00, inactive 09:00, monthly report 1st 08:00)');
}

module.exports = { startJobs, expiryJob, inactiveJob, monthlyReportJob };
