const express = require('express');
const { db } = require('../config/firebase');
const requireAuth = require('../middleware/auth');
const asyncHandler = require('../utils/async-handler');
const ApiError = require('../utils/api-error');
const { isDateKey, addDays, todayKey, startOfWeek } = require('../utils/dates');
const { toJson } = require('../utils/serialize');
const { buildWeeklyReport } = require('../services/weekly-report');

const router = express.Router();

router.use(requireAuth);

/** All records of one sub-collection between two dateKeys (inclusive). */
async function recordsBetween(uid, collection, from, to) {
  const snapshot = await db
    .collection('users')
    .doc(uid)
    .collection(collection)
    .where('dateKey', '>=', from)
    .where('dateKey', '<=', to)
    .get();
  return snapshot.docs.map((doc) => toJson(doc.data()));
}

// GET /api/reports/weekly?weekStart=2026-11-30
// Without weekStart, the current week (Monday to Sunday) is used.
router.get(
  '/weekly',
  asyncHandler(async (req, res) => {
    const requested = req.query.weekStart;
    if (requested !== undefined && !isDateKey(requested)) {
      throw ApiError.badRequest('weekStart must be a date in the format YYYY-MM-DD.');
    }

    const weekStart = startOfWeek(requested || todayKey());
    const weekEnd = addDays(weekStart, 6);
    const userRef = db.collection('users').doc(req.uid);

    // Read everything at the same time to keep the response fast.
    const [activities, workouts, water, sleep, bmi, goalsDoc] = await Promise.all([
      recordsBetween(req.uid, 'activities', weekStart, weekEnd),
      recordsBetween(req.uid, 'workouts', weekStart, weekEnd),
      recordsBetween(req.uid, 'water_records', weekStart, weekEnd),
      recordsBetween(req.uid, 'sleep_records', weekStart, weekEnd),
      recordsBetween(req.uid, 'bmi_records', weekStart, weekEnd),
      userRef.collection('goals').doc('daily_goals').get(),
    ]);

    const report = buildWeeklyReport({
      weekStart,
      activities,
      workouts,
      water,
      sleep,
      bmi,
      goals: goalsDoc.exists ? goalsDoc.data() : undefined,
    });

    res.json(report);
  })
);

module.exports = router;
