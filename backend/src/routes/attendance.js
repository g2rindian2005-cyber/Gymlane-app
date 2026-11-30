// Attendance routes — QR check-in/out + history.
// Mounted by the parent as /api/attendance (index.js wiring).
const express = require('express');
const {
  getMyQr,
  checkIn,
  checkOut,
  listAttendance,
  getTodayAttendance,
  getMemberAttendance,
} = require('../controllers/attendanceController');
const { auth, authorize, loadProfile } = require('../middleware/auth');

const router = express.Router();

router.use(auth);

// Member self-service.
router.get('/my-qr', authorize('MEMBER'), loadProfile, getMyQr);
router.get('/me', authorize('MEMBER'), loadProfile, getMemberAttendance);

// Front-desk (Receptionist/Admin) operations.
router.post('/check-in', authorize('ADMIN', 'RECEPTIONIST'), checkIn);
router.post('/check-out', authorize('ADMIN', 'RECEPTIONIST'), checkOut);
router.get('/today', authorize('ADMIN', 'RECEPTIONIST'), getTodayAttendance);
router.get('/', authorize('ADMIN', 'RECEPTIONIST'), listAttendance);

module.exports = router;
