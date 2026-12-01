const test = require('node:test');
const assert = require('node:assert/strict');
const { validateRecord, calculateBmi, bmiCategory } = require('../src/validation/records');

process.env.APP_UTC_OFFSET = '+05:30';

// Fixed "now": 2 Dec 2026, 10:00 AM in Sri Lanka.
const now = new Date('2026-12-02T10:00:00+05:30');

test('valid activity is accepted with the app field names', () => {
  const { data, errors } = validateRecord(
    'activities',
    { date: '2026-12-01', steps: 9000, calories: 400 },
    now
  );
  assert.equal(errors, undefined);
  assert.equal(data.dateKey, '2026-12-01');
  assert.equal(data.steps, 9000);
  assert.equal(data.notes, '');
});

test('steps as text or negative numbers are rejected', () => {
  assert.ok(validateRecord('activities', { date: '2026-12-01', steps: 'abc', calories: 0 }, now).errors);
  assert.ok(validateRecord('activities', { date: '2026-12-01', steps: -5, calories: 0 }, now).errors);
});

test('future and invalid dates are rejected', () => {
  assert.ok(validateRecord('activities', { date: '2026-12-03', steps: 1, calories: 1 }, now).errors);
  assert.ok(validateRecord('activities', { date: '2026-02-30', steps: 1, calories: 1 }, now).errors);
});

test('workout needs a known type and sensible duration', () => {
  const ok = validateRecord('workouts', { date: '2026-12-01', type: 'running', durationMinutes: 30 }, now);
  assert.equal(ok.data.intensity, 'moderate');
  assert.equal(ok.data.calories, null);

  assert.ok(validateRecord('workouts', { date: '2026-12-01', type: 'flying', durationMinutes: 30 }, now).errors);
  assert.ok(validateRecord('workouts', { date: '2026-12-01', type: 'yoga', durationMinutes: 0 }, now).errors);
});

test('water amount must be between 50 and 2000 ml', () => {
  assert.ok(validateRecord('water', { date: '2026-12-01', amountMl: 0 }, now).errors);
  assert.ok(validateRecord('water', { date: '2026-12-01', amountMl: 2500 }, now).errors);
  const ok = validateRecord('water', { date: '2026-12-01', time: '21:30', amountMl: 250 }, now);
  assert.equal(ok.data.date.toISOString(), '2026-12-01T16:00:00.000Z');
});

test('overnight sleep moves the bedtime to the previous day', () => {
  const { data } = validateRecord(
    'sleep',
    { date: '2026-12-02', bedtime: '23:00', wakeTime: '06:30' },
    now
  );
  assert.equal(data.durationMinutes, 450);
  assert.equal(data.dateKey, '2026-12-02');
});

test('sleep longer than 16 hours or in the future is rejected', () => {
  assert.ok(validateRecord('sleep', { date: '2026-12-01', bedtime: '13:00', wakeTime: '06:00' }, now).errors);
  assert.ok(validateRecord('sleep', { date: '2026-12-02', bedtime: '23:00', wakeTime: '11:00' }, now).errors);
});

test('BMI is calculated and categorised like the app', () => {
  assert.equal(calculateBmi(153, 53), 22.6);
  assert.equal(bmiCategory(18.4), 'underweight');
  assert.equal(bmiCategory(22.6), 'healthy');
  assert.equal(bmiCategory(27), 'overweight');
  assert.equal(bmiCategory(30), 'obese');
  assert.ok(validateRecord('bmi', { date: '2026-12-01', heightCm: 20, weightKg: 53 }, now).errors);
});

test('non-object bodies are rejected', () => {
  assert.ok(validateRecord('water', null, now).errors);
  assert.ok(validateRecord('water', [1, 2], now).errors);
});
