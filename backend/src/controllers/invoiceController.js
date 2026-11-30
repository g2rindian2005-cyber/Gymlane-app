// Invoice controller — list, view, PDF download, void.
const prisma = require('../config/prisma');
const { audit } = require('../utils/audit');
const { generateInvoicePdf } = require('../services/invoicePdf');

function parsePagination(req) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

function pageShape(items, total, page, limit) {
  return { items, total, page, pages: Math.ceil(total / limit) || 1 };
}

// Members may only see their own invoices; staff see everything.
function memberScope(req) {
  if (req.user && req.user.role === 'MEMBER') {
    const member = req.profile && req.profile.member;
    if (!member) return { error: 'Member profile not found' };
    return { memberId: member.id };
  }
  return {};
}

// GET /api/invoices — filter memberId/status; pagination.
async function listInvoices(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req);
    const { memberId, status } = req.query;
    const scope = memberScope(req);
    if (scope.error) return res.status(404).json({ error: scope.error });

    const where = {};
    if (scope.memberId) where.memberId = scope.memberId;
    else if (memberId) where.memberId = Number(memberId);
    if (status) where.status = String(status).toUpperCase();

    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        include: { member: { include: { user: true } }, payment: true },
        orderBy: { issuedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.invoice.count({ where }),
    ]);
    return res.json(pageShape(invoices, total, page, limit));
  } catch (err) {
    return next(err);
  }
}

async function findInvoiceForRequest(req) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: Number(req.params.id) },
    include: { member: { include: { user: true } }, payment: true },
  });
  if (!invoice) return { error: 'Invoice not found', status: 404 };
  if (req.user && req.user.role === 'MEMBER') {
    const member = req.profile && req.profile.member;
    if (!member || invoice.memberId !== member.id) {
      return { error: 'Invoice not found', status: 404 };
    }
  }
  return { invoice };
}

// GET /api/invoices/:id — include member + payment.
async function getInvoice(req, res, next) {
  try {
    const { invoice, error, status } = await findInvoiceForRequest(req);
    if (error) return res.status(status).json({ error });
    return res.json(invoice);
  } catch (err) {
    return next(err);
  }
}

// GET /api/invoices/:id/pdf — regenerate the PDF and stream it as a download.
async function downloadInvoice(req, res, next) {
  try {
    const { invoice, error, status } = await findInvoiceForRequest(req);
    if (error) return res.status(status).json({ error });

    const member = invoice.member;
    const payment = invoice.payment || null;
    const pdfBuffer = await generateInvoicePdf(invoice, member, payment);

    const filename = `${invoice.invoiceNo || `INV-${invoice.id}`}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
}

// POST /api/invoices/:id/void — set status VOID (Admin only).
async function voidInvoice(req, res, next) {
  try {
    const id = Number(req.params.id);
    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    if (invoice.status === 'VOID') {
      return res.status(400).json({ error: 'Invoice is already void' });
    }
    const updated = await prisma.invoice.update({
      where: { id },
      data: { status: 'VOID' },
      include: { member: { include: { user: true } }, payment: true },
    });
    await audit(req.user && req.user.id, 'VOID_INVOICE', 'invoices', id, invoice.invoiceNo);
    return res.json(updated);
  } catch (err) {
    return next(err);
  }
}

module.exports = { listInvoices, getInvoice, downloadInvoice, voidInvoice };
