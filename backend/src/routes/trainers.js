// Trainer routes.
const express = require('express');
const {
  listTrainers,
  getTrainer,
  createTrainer,
  updateTrainer,
  deleteTrainer,
  getTrainerMembers,
  assignMember,
  unassignMember,
  getMyProfile,
  getMyMembers,
} = require('../controllers/trainerController');
const { auth, authorize, loadProfile } = require('../middleware/auth');

const router = express.Router();

router.use(auth);

// Self-service for trainers — before /:id so "me" is not captured as an id.
router.get('/me/profile', loadProfile, authorize('TRAINER'), getMyProfile);
router.get('/me/members', loadProfile, authorize('TRAINER'), getMyMembers);

// Admin manages trainers; receptionists can view and assign.
router.get('/', authorize('ADMIN', 'RECEPTIONIST'), listTrainers);
router.post('/', authorize('ADMIN'), createTrainer);
router.get('/:id/members', loadProfile, authorize('ADMIN', 'RECEPTIONIST', 'TRAINER'), getTrainerMembers);
router.post('/:id/assign', authorize('ADMIN', 'RECEPTIONIST'), assignMember);
router.delete('/:id/members/:memberId', authorize('ADMIN', 'RECEPTIONIST'), unassignMember);
router.get('/:id', loadProfile, authorize('ADMIN', 'RECEPTIONIST', 'TRAINER'), getTrainer);
router.put('/:id', authorize('ADMIN'), updateTrainer);
router.delete('/:id', authorize('ADMIN'), deleteTrainer);

module.exports = router;
