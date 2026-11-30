// Payment controller — record payments, auto-generate invoices, refunds.
const prisma = require('../config/prisma');
const { audit } = require('../utils/audit');
const { sendMail } = require('../services/email');
const { notify, notifyAdmins } = require('../services/notify');

const PAYMENT_METHODS = ['CASH', 'UPI', 'CARD', 'ONLINE_TEST'];

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function pageShape(items, total, page, limit) {
  return { items, total, page, pages: Math.ceil(total / limit) || 1 };
}

function dateRangeFilter(from, to) {
  if (!from && !to) return undefined;
  const range = {};
  if (from) {
    const d = new Date(from);
    if (!Number.isNaN(d.getTime())) range.gte = d;
  }
  if (to) {
    const d = new Date(to);
    if (!Number.isNaN(d.getTime())) {
      // Include the whole "to" day when only a date was supplied.
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) d.setHours(23, 59, 59, 999);
      range.lte = d;
    }
  }
  return Object.keys(range).length ? range : undefined;
}

async function nextInvoiceNo() {
  const year = new Date().getFullYear();
  const start = new Date(`${year}-01-01T00:00:00.000Z`);
  const end = new Date(`${year + 1}-01-01T00:00:00.000Z`);
  const count = await prisma.invoice.count({
    where: { issuedAt: { gte: start, lt: end } },
  });
  return `INV-${year}-${String(count + 1).padStart(4, '0')}`;
}

// GET /api/payments — Admin/Receptionist list (filter memberId, status, date range).
async function listPayments(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req);
    const { memberId, status, from, to } = req.query;
    const where = {};
    if (memberId) where.memberId = Number(memberId);
    if (status) where.status = String(status).toUpperCase();
    const createdAt = dateRangeFilter(from, to);
    if (createdAt) where.createdAt = createdAt;

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: { member: { include: { user: true } }, subscription: true, invoice: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.payment.count({ where }),
    ]);
    return res.json(pageShape(payments, total, page, limit));
  } catch (err) {
    return next(err);
  }
}

// GET /api/payments/:id — include member + subscription + invoice.
async function getPayment(req, res, next) {
  try {
    const payment = await prisma.payment.findUnique({
      where: { id: Number(req.params.id) },
      include: { member: { include: { user: true } }, subscription: { include: { plan: true } }, invoice: true },
    });
    if (!payment) return res.status(404).json({ error: 'Payment not found' });
    return res.json(payment);
  } catch (err) {
    return next(err);
  }
}

// POST /api/payments — Admin/Receptionist records a payment; auto-creates invoice.
async function createPayment(req, res, next) {
  try {
    const { memberId, amount, method, subscriptionId, transactionRef, notes } = req.body;
    if (memberId === undefined || amount === undefined || !method) {
      return res.status(400).json({ error: 'memberId, amount and method are required' });
    }
    const methodUpper = String(method).toUpperCase();
    if (!PAYMENT_METHODS.includes(methodUpper)) {
      return res.status(400).json({ error: `method must be one of: ${PAYMENT_METHODS.join(', ')}` });
    }
    const amountNum = Number(amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }

    const member = await prisma.member.findUnique({
      where: { id: Number(memberId) },
      include: { user: true },
    });
    if (!member) return res.status(404).json({ error: 'Member not found' });

    let subscription = null;
    if (subscriptionId !== undefined && subscriptionId !== null) {
      subscription = await prisma.subscription.findUnique({
        where: { id: Number(subscriptionId) },
        include: { plan: true },
      });
      if (!subscription) return res.status(404).json({ error: 'Subscription not found' });
      if (subscription.memberId !== member.id) {
        return res.status(400).json({ error: 'Subscription does not belong to this member' });
      }
    }

    const invoiceNo = await nextInvoiceNo();

    const { payment, invoice } = await prisma.$transaction(async (tx) => {
      const createdPayment = await tx.payment.create({
        data: {
          memberId: member.id,
          subscriptionId: subscription ? subscription.id : null,
          amount: amountNum,
          method: methodUpper,
          status: 'COMPLETED',
          transactionRef: transactionRef || null,
          notes: notes || null,
          receivedById: req.user ? req.user.id : null,
        },
      });
      const createdInvoice = await tx.invoice.create({
        data: {
          invoiceNo,
          paymentId: createdPayment.id,
          memberId: member.id,
          amount: amountNum,
          taxAmount: 0,
          totalAmount: amountNum,
          status: 'ISSUED',
        },
      });
      return { payment: createdPayment, invoice: createdInvoice };
    });

    await audit(req.user && req.user.id, 'CREATE_PAYMENT', 'payments', payment.id,
      `Payment ${money(payment.amount)} (${methodUpper}) for member ${member.membershipId}, invoice ${invoiceNo}`);

    // Payment confirmation email (best-effort: never fail the payment if mail fails).
    const email = member.user && member.user.email;
    if (email) {
      try {
        await sendMail({
          to: email,
          subject: 'Payment received — Gymlane',
          text: `Hi ${member.user.fullName},\n\nThank you! We have received your payment of Rs. ${amountNum.toFixed(2)} via ${methodUpper}.\nInvoice number: ${invoiceNo}\n${transactionRef ? `Transaction reference: ${transactionRef}\n` : ''}\n— Team Gymlane`,
          html: `<p>Hi ${member.user.fullName},</p><p>Thank you! We have received your payment of <strong>Rs. ${amountNum.toFixed(2)}</strong> via <strong>${methodUpper}</strong>.</p><p>Invoice number: <strong>${invoiceNo}</strong></p>${transactionRef ? `<p>Transaction reference: ${transactionRef}</p>` : ''}<p>— Team Gymlane</p>`,
        });
      } catch (mailErr) {
        console.error('[payment] confirmation email failed:', mailErr.message);
      }
    }

    // Notify the member + admins (best-effort: never fail the payment if notify fails).
    try {
      const planName = subscription && subscription.plan ? subscription.plan.name : 'your subscription';
      await notify(member.user.id, {
        type: 'PAYMENT',
        title: 'Payment received',
        message: `Payment of ₹${amountNum.toFixed(2)} received for ${planName}. Thank you!`,
      });
      await notifyAdmins({
        type: 'PAYMENT',
        title: 'Payment received',
        message: `₹${amountNum.toFixed(2)} received from ${member.user.fullName}.`,
      });
    } catch (notifyErr) {
      console.error('[payment] payment notification failed:', notifyErr.message);
    }

    const full = await prisma.payment.findUnique({
      where: { id: payment.id },
      include: { member: { include: { user: true } }, subscription: true, invoice: true },
    });
    return res.status(201).json({ payment: full || payment, invoice });
  } catch (err) {
    return next(err);
  }
}

function money(value) {
  return Number(value == null ? 0 : value).toFixed(2);
}

// POST /api/payments/:id/refund — mark a payment REFUNDED.
async function recordRefund(req, res, next) {
  try {
    const id = Number(req.params.id);
    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) return res.status(404).json({ error: 'Payment not found' });
    if (payment.status === 'REFUNDED') {
      return res.status(400).json({ error: 'Payment is already refunded' });
    }
    const { notes } = req.body || {};
    const updated = await prisma.payment.update({
      where: { id },
      data: {
        status: 'REFUNDED',
        ...(notes !== undefined ? { notes } : {}),
      },
      include: { member: { include: { user: true } }, subscription: true, invoice: true },
    });
    await audit(req.user && req.user.id, 'REFUND_PAYMENT', 'payments', id,
      `Payment ${money(payment.amount)} refunded${notes ? `: ${notes}` : ''}`);
    return res.json(updated);
  } catch (err) {
    return next(err);
  }
}

// GET /api/payments/mine — the logged-in member's own payment history.
// Also serves GET /api/payments/member/:memberId for Admin/Receptionist.
async function getMemberPayments(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req);
    const { status, from, to } = req.query;
    let memberId;

    if (req.params.memberId) {
      // Staff lookup by member id.
      memberId = Number(req.params.memberId);
      const member = await prisma.member.findUnique({ where: { id: memberId } });
      if (!member) return res.status(404).json({ error: 'Member not found' });
    } else {
      // Own history: resolve member from the logged-in profile.
      const profile = req.profile;
      const member = profile && profile.member;
      if (!member) return res.status(404).json({ error: 'Member profile not found' });
      memberId = member.id;
    }

    const where = { memberId };
    if (status) where.status = String(status).toUpperCase();
    const createdAt = dateRangeFilter(from, to);
    if (createdAt) where.createdAt = createdAt;

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: { subscription: { include: { plan: true } }, invoice: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.payment.count({ where }),
    ]);
    return res.json(pageShape(payments, total, page, limit));
  } catch (err) {
    return next(err);
  }
}

module.exports = { listPayments, getPayment, createPayment, recordRefund, getMemberPayments };
