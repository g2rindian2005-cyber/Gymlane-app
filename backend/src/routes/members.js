// Member routes.
const express = require('express');
const {
  listMembers,
  getMember,
  getMemberByMembershipId,
  createMember,
  updateMember,
  deleteMember,
  getMyProfile,
  updateMyProfile,
} = require('../controllers/memberController');
const { auth, authorize, loadProfile } = require('../middleware/auth');

const router = express.Router();

router.use(auth);

// Self-service — declared before /:id so "me" is not captured as an id.
// Members can only reach their own profile through these two routes.
router.get('/me/profile', loadProfile, authorize('MEMBER'), getMyProfile);
router.put('/me/profile', loadProfile, authorize('MEMBER'), updateMyProfile);

// Staff routes.
router.get('/', authorize('ADMIN', 'RECEPTIONIST'), listMembers);
router.post('/', authorize('ADMIN', 'RECEPTIONIST'), createMember);
router.get('/membership/:membershipId', authorize('ADMIN', 'RECEPTIONIST'), getMemberByMembershipId);
router.get('/:id', authorize('ADMIN', 'RECEPTIONIST'), getMember);
router.put('/:id', authorize('ADMIN', 'RECEPTIONIST'), updateMember);
router.delete('/:id', authorize('ADMIN'), deleteMember);

module.exports = router;
