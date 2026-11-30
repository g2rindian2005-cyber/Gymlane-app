// Auth routes — Cognito only.
// Sign-up / sign-in / email verification (OTP) / forgot-password run
// through Cognito directly from the frontend (frontend/src/api/cognito.js).
// This router only serves GET /api/auth/me (current user + DB profile);
// the auth middleware resolves/links the DB user by the Cognito token email.
const express = require('express');
const { me } = require('../controllers/authController');
const { auth } = require('../middleware/auth');

const router = express.Router();

router.get('/me', auth, me);

module.exports = router;
