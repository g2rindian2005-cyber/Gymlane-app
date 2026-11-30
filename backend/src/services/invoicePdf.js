// Invoice PDF generation (PDFKit) — returns a Buffer with the PDF bytes.
const PDFDocument = require('pdfkit');

function money(value) {
  const n = Number(value == null ? 0 : value);
  return `Rs. ${Number.isFinite(n) ? n.toFixed(2) : '0.00'}`;
}

function fmtDate(value) {
  const d = value ? new Date(value) : new Date();
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// generateInvoicePdf(invoice, member, payment)
// invoice: Prisma Invoice (amount, taxAmount, totalAmount, invoiceNo, issuedAt, status)
// member:  Prisma Member, ideally with user included (for name/email)
// payment: Prisma Payment or null (method / transactionRef shown when present)
// Returns Promise<Buffer>.
function generateInvoicePdf(invoice, member, payment) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const memberName = (member && member.user && member.user.fullName)
        || (member && member.fullName)
        || 'Member';
      const memberEmail = (member && member.user && member.user.email) || '';
      const membershipId = (member && member.membershipId) || '';
      const invoiceNo = invoice.invoiceNo || '';
      const issuedAt = invoice.issuedAt || invoice.createdAt || new Date();
      const amount = Number(invoice.amount || 0);
      const tax = Number(invoice.taxAmount || 0);
      const total = Number(invoice.totalAmount || amount + tax);

      // ---- Header ----
      doc.fontSize(26).font('Helvetica-Bold').fillColor('#0f172a').text('Gymlane', 50, 50);
      doc.fontSize(10).font('Helvetica').fillColor('#64748b')
        .text('Smart Gym Management & Automation', 50, 80);
      doc.fontSize(10).fillColor('#0f172a')
        .text('INVOICE', 400, 50, { align: 'right' })
        .font('Helvetica-Bold').fontSize(13).text(invoiceNo, 400, 68, { align: 'right' });
      doc.fontSize(10).font('Helvetica').fillColor('#64748b')
        .text(`Issued: ${fmtDate(issuedAt)}`, 400, 88, { align: 'right' })
        .text(`Status: ${invoice.status || 'ISSUED'}`, 400, 102, { align: 'right' });

      doc.moveTo(50, 125).lineTo(545, 125).strokeColor('#e2e8f0').lineWidth(1).stroke();

      // ---- Billed to ----
      doc.fontSize(11).font('Helvetica-Bold').fillColor('#0f172a').text('Billed To', 50, 145);
      doc.fontSize(11).font('Helvetica').text(memberName, 50, 162);
      if (membershipId) doc.text(`Membership ID: ${membershipId}`, 50, 178);
      if (memberEmail) doc.text(memberEmail, 50, membershipId ? 194 : 178);

      // Payment details (right column)
      let payY = 145;
      doc.fontSize(11).font('Helvetica-Bold').fillColor('#0f172a').text('Payment', 350, payY);
      doc.fontSize(11).font('Helvetica');
      if (payment) {
        doc.text(`Method: ${payment.method || '-'}`, 350, payY + 17);
        if (payment.transactionRef) doc.text(`Reference: ${payment.transactionRef}`, 350, payY + 33);
        doc.text(`Payment status: ${payment.status || '-'}`, 350, payY + (payment.transactionRef ? 49 : 33));
      } else {
        doc.text('No payment recorded', 350, payY + 17);
      }

      // ---- Line items ----
      const tableTop = 250;
      doc.moveTo(50, tableTop).lineTo(545, tableTop).strokeColor('#0f172a').lineWidth(1).stroke();
      doc.fontSize(11).font('Helvetica-Bold').fillColor('#0f172a')
        .text('Description', 50, tableTop + 8)
        .text('Amount', 400, tableTop + 8, { align: 'right', width: 145 });
      doc.moveTo(50, tableTop + 28).lineTo(545, tableTop + 28).strokeColor('#e2e8f0').lineWidth(1).stroke();

      const lineDesc = payment && payment.subscriptionId
        ? `Membership payment${payment.subscriptionId ? ` (Subscription #${payment.subscriptionId})` : ''}`
        : 'Membership payment';
      doc.fontSize(11).font('Helvetica').fillColor('#0f172a')
        .text(lineDesc, 50, tableTop + 40)
        .text(money(amount), 400, tableTop + 40, { align: 'right', width: 145 });

      const totalsY = tableTop + 80;
      doc.moveTo(350, totalsY).lineTo(545, totalsY).strokeColor('#e2e8f0').lineWidth(1).stroke();
      doc.fontSize(11).font('Helvetica').fillColor('#334155')
        .text('Subtotal', 350, totalsY + 10)
        .text(money(amount), 400, totalsY + 10, { align: 'right', width: 145 });
      doc.text('Tax', 350, totalsY + 28)
        .text(money(tax), 400, totalsY + 28, { align: 'right', width: 145 });
      doc.moveTo(350, totalsY + 48).lineTo(545, totalsY + 48).strokeColor('#e2e8f0').lineWidth(1).stroke();
      doc.fontSize(13).font('Helvetica-Bold').fillColor('#0f172a')
        .text('Total', 350, totalsY + 58)
        .text(money(total), 400, totalsY + 58, { align: 'right', width: 145 });

      // ---- Footer ----
      const footerY = 700;
      doc.moveTo(50, footerY).lineTo(545, footerY).strokeColor('#e2e8f0').lineWidth(1).stroke();
      doc.fontSize(10).font('Helvetica').fillColor('#64748b')
        .text('Thank you for training with Gymlane!', 50, footerY + 12)
        .text(`Invoice ${invoiceNo} — please quote this number for any payment queries.`, 50, footerY + 28)
        .text('This is a computer-generated invoice and does not require a signature.', 50, footerY + 44);

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateInvoicePdf };
