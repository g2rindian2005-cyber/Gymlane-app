// Email service (Nodemailer). If SMTP is not configured, emails are
// logged to the console instead of being sent — useful for local dev.
const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) return null;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transporter;
}

async function sendMail({ to, subject, text, html, attachments }) {
  const t = getTransporter();
  if (!t) {
    console.log(`[email:console] To: ${to}\nSubject: ${subject}\n${text || ''}`);
    return { console: true };
  }
  return t.sendMail({
    from: process.env.SMTP_FROM || 'Gymlane <no-reply@gymlane.local>',
    to,
    subject,
    text,
    html,
    attachments,
  });
}

module.exports = { sendMail };
