const { addDays } = require('../utils/dates');

/** Same starting goals as the mobile app (users can change them in the app). */
const DEFAULT_GOALS = {
  dailySteps: 8000,
  dailyCalories: 500,
  dailyWaterMl: 2000,
  dailySleepHours: 8,
  weeklyWorkoutMinutes: 150,
};

function round(value, places = 1) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function average(values) {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Reads the goals document, using defaults for missing or invalid values. */
function readGoals(raw = {}) {
  const goals = { ...DEFAULT_GOALS };
  for (const key of Object.keys(DEFAULT_GOALS)) {
    if (typeof raw[key] === 'number' && raw[key] > 0) goals[key] = raw[key];
  }
  return goals;
}

/**
 * Builds a Monday-to-Sunday summary from plain record objects.
 * This function does not touch Firestore, so it can be unit tested.
 *
 * Calories are not counted twice: a day's total is the everyday activity
 * calories plus the calories of that day's workouts, the same rule as the app.
 */
function buildWeeklyReport({
  weekStart,
  activities = [],
  workouts = [],
  water = [],
  sleep = [],
  bmi = [],
  goals: rawGoals,
}) {
  const goals = readGoals(rawGoals);
  const dayKeys = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const days = dayKeys.map((dateKey) => {
    const activity = activities.find((a) => a.dateKey === dateKey);
    const dayWorkouts = workouts.filter((w) => w.dateKey === dateKey);
    const dayWater = water.filter((w) => w.dateKey === dateKey);
    const night = sleep.find((s) => s.dateKey === dateKey);

    const workoutCalories = dayWorkouts.reduce((sum, w) => sum + (w.calories || 0), 0);
    const hasCalories = !!activity || dayWorkouts.some((w) => typeof w.calories === 'number');

    return {
      dateKey,
      steps: activity ? activity.steps : null,
      calories: hasCalories ? (activity ? activity.calories : 0) + workoutCalories : null,
      waterMl: dayWater.length ? dayWater.reduce((sum, w) => sum + w.amountMl, 0) : null,
      sleepHours: night ? round(night.durationMinutes / 60) : null,
      workoutMinutes: dayWorkouts.reduce((sum, w) => sum + w.durationMinutes, 0),
      workoutCount: dayWorkouts.length,
    };
  });

  const logged = (field) => days.map((d) => d[field]).filter((v) => v !== null);
  const steps = logged('steps');
  const calories = logged('calories');
  const waterMl = logged('waterMl');
  const sleepHours = logged('sleepHours');

  const workoutMinutes = days.reduce((sum, d) => sum + d.workoutMinutes, 0);
  const workoutCount = days.reduce((sum, d) => sum + d.workoutCount, 0);
  const daysLogged = days.filter(
    (d) =>
      d.steps !== null ||
      d.calories !== null ||
      d.waterMl !== null ||
      d.sleepHours !== null ||
      d.workoutCount > 0
  ).length;

  const latestBmi = [...bmi].sort((a, b) =>
    String(b.date ?? b.dateKey).localeCompare(String(a.date ?? a.dateKey))
  )[0];

  return {
    weekStart,
    weekEnd: dayKeys[6],
    goals,
    daysLogged,
    summary: {
      steps: {
        total: steps.reduce((s, v) => s + v, 0),
        dailyAverage: steps.length ? Math.round(average(steps)) : null,
        daysGoalMet: steps.filter((v) => v >= goals.dailySteps).length,
      },
      calories: {
        total: calories.reduce((s, v) => s + v, 0),
        dailyAverage: calories.length ? Math.round(average(calories)) : null,
        daysGoalMet: calories.filter((v) => v >= goals.dailyCalories).length,
      },
      water: {
        dailyAverageMl: waterMl.length ? Math.round(average(waterMl)) : null,
        daysGoalMet: waterMl.filter((v) => v >= goals.dailyWaterMl).length,
      },
      sleep: {
        averageHours: sleepHours.length ? round(average(sleepHours)) : null,
        nightsLogged: sleepHours.length,
        nightsGoalMet: sleepHours.filter((v) => v >= goals.dailySleepHours).length,
      },
      workouts: {
        count: workoutCount,
        totalMinutes: workoutMinutes,
        goalMinutes: goals.weeklyWorkoutMinutes,
        goalPercent: Math.min(100, Math.round((workoutMinutes / goals.weeklyWorkoutMinutes) * 100)),
      },
      latestBmi: latestBmi
        ? { bmi: latestBmi.bmi, category: latestBmi.category, dateKey: latestBmi.dateKey }
        : null,
    },
    days,
  };
}

module.exports = { buildWeeklyReport, readGoals, DEFAULT_GOALS };
