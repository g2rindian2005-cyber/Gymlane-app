// Workout routes — plans + logs.
// Mounted by the parent as /api/workouts (index.js wiring).
const express = require('express');
const {
  listWorkoutPlans,
  getWorkoutPlan,
  createWorkoutPlan,
  updateWorkoutPlan,
  deleteWorkoutPlan,
  logWorkout,
  getMyWorkoutLogs,
  getMemberWorkoutLogs,
} = require('../controllers/workoutController');
const { auth, authorize, loadProfile } = require('../middleware/auth');

const router = express.Router();

router.use(auth);

// Member workout logging (defined before /:id so 'log'/'logs' are not
// captured as a plan id).
router.post('/log', authorize('MEMBER'), loadProfile, logWorkout);
router.get('/logs/me', authorize('MEMBER'), loadProfile, getMyWorkoutLogs);
router.get('/logs/member/:memberId', authorize('TRAINER', 'ADMIN'), getMemberWorkoutLogs);

// Plans — readable by any authenticated user; writes are Trainer/Admin.
router.get('/', listWorkoutPlans);
router.get('/:id', getWorkoutPlan);
router.post('/', authorize('TRAINER', 'ADMIN'), createWorkoutPlan);
router.put('/:id', authorize('TRAINER', 'ADMIN'), updateWorkoutPlan);
router.delete('/:id', authorize('TRAINER', 'ADMIN'), deleteWorkoutPlan);

module.exports = router;
