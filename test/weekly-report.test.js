const test = require('node:test');
const assert = require('node:assert/strict');
const { buildWeeklyReport } = require('../src/services/weekly-report');
const { startOfWeek, addDays, todayKey } = require('../src/utils/dates');

test('weeks start on Monday', () => {
  assert.equal(startOfWeek('2026-12-02'), '2026-11-30'); // Wednesday → Monday
  assert.equal(startOfWeek('2026-11-30'), '2026-11-30'); // Monday stays
  assert.equal(startOfWeek('2026-12-06'), '2026-11-30'); // Sunday → Monday
});

test('addDays crosses month boundaries', () => {
  assert.equal(addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(addDays('2026-12-01', -1), '2026-11-30');
});

test('todayKey uses the app time zone', () => {
  process.env.APP_UTC_OFFSET = '+05:30';
  // 20:00 UTC on 1 Dec is 01:30 on 2 Dec in Sri Lanka.
  assert.equal(todayKey(new Date('2026-12-01T20:00:00Z')), '2026-12-02');
});

test('empty week gives a report with no data', () => {
  const report = buildWeeklyReport({ weekStart: '2026-11-30' });
  assert.equal(report.weekEnd, '2026-12-06');
  assert.equal(report.days.length, 7);
  assert.equal(report.daysLogged, 0);
  assert.equal(report.summary.steps.dailyAverage, null);
  assert.equal(report.goals.dailySteps, 8000);
});

test('totals, averages and goals are calculated', () => {
  const report = buildWeeklyReport({
    weekStart: '2026-11-30',
    activities: [
      { dateKey: '2026-11-30', steps: 9000, calories: 300 },
      { dateKey: '2026-12-01', steps: 3000, calories: 500 },
    ],
    workouts: [
      { dateKey: '2026-11-30', durationMinutes: 30, calories: 250 },
      { dateKey: '2026-12-01', durationMinutes: 20, calories: null },
    ],
    water: [
      { dateKey: '2026-12-01', amountMl: 1500 },
      { dateKey: '2026-12-01', amountMl: 500 },
    ],
    sleep: [{ dateKey: '2026-12-01', durationMinutes: 300 }],
    bmi: [{ dateKey: '2026-11-30', date: '2026-11-30T14:17:00.000Z', bmi: 22.6, category: 'healthy' }],
    goals: { dailySteps: 10000, weeklyWorkoutMinutes: 100 },
  });

  const { summary } = report;
  assert.equal(report.daysLogged, 2);
  assert.equal(summary.steps.total, 12000);
  assert.equal(summary.steps.dailyAverage, 6000);
  assert.equal(summary.steps.daysGoalMet, 0); // custom goal 10,000
  // 30 Nov: 300 + 250 = 550, 1 Dec: 500 + 0 = 500 (nothing counted twice)
  assert.equal(summary.calories.total, 1050);
  assert.equal(summary.water.dailyAverageMl, 2000);
  assert.equal(summary.water.daysGoalMet, 1);
  assert.equal(summary.sleep.averageHours, 5);
  assert.equal(summary.workouts.totalMinutes, 50);
  assert.equal(summary.workouts.goalPercent, 50);
  assert.equal(summary.latestBmi.bmi, 22.6);
});
