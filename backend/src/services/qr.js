// QR code service — membership card QR generation.
//
// SECURITY: the QR encodes ONLY the member's server-generated opaque
// token (member.qrToken) as a JSON payload {"t": "<token>"}.
// It NEVER encodes a name, email, phone, membership ID or any other
// personal data. The backend resolves the token against the DB at
// check-in time (see attendanceController.checkIn) and verifies the
// member status + active subscription there.
const QRCode = require('qrcode');

// Payload format: JSON string {"t": "<qrToken>"}.
// checkIn / checkOut accept both this JSON form and a bare token.
function qrPayload(member) {
  return JSON.stringify({ t: member.qrToken });
}

async function getMemberQrDataUrl(member) {
  if (!member || !member.qrToken) {
    throw new Error('Member has no QR token');
  }
  return QRCode.toDataURL(qrPayload(member), {
    errorCorrectionLevel: 'M',
    width: 256,
    margin: 1,
  });
}

module.exports = { getMemberQrDataUrl, qrPayload };
