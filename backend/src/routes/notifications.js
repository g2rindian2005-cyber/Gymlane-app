// Notification routes (any authenticated user, own notifications only).
const express = require('express');
const { listNotifications, markRead, markAllRead } = require('../controllers/notificationController');
const { auth } = require('../middleware/auth');

const router = express.Router();

router.use(auth);
router.get('/', listNotifications);
router.post('/read-all', markAllRead);
router.post('/:id/read', markRead);

module.exports = router;
