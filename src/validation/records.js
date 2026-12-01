const { isDateKey, isTime, toLocalDate, addDays } = require('../utils/dates');

/**
 * Record types the API supports. "collection" is the Firestore
 * sub-collection under users/{uid}, the same one the mobile app uses.
 * "idIsDate" means the document ID is the dateKey (one record per day).
 */
const RECORD_TYPES = {
  activities: { collection: 'activities', idIsDate: true },
  workouts: { collection: 'workouts', idIsDate: false },
  water: { collection: 'water_records', idIsDate: false },
  sleep: { collection: 'sleep_records', idIsDate: true },
  bmi: { collection: 'bmi_records', idIsDate: false },
};

const WORKOUT_TYPES = ['walking', 'running', 'cycling', 'yoga', 'strength', 'cardio', 'other'];
const INTENSITIES = ['low', 'moderate', 'high'];
const SLEEP_QUALITIES = ['poor', 'fair', 'good', 'excellent'];

// ---------- Small field checks (same limits as the mobile app forms) ----------

function checkDate(body, errors, now) {
  if (!isDateKey(body.date)) {
    errors.push('date must be a valid date in the format YYYY-MM-DD.');
    return null;
  }
  if (toLocalDate(body.date) > now) {
    errors.push('date cannot be in the future.');
  }
  return body.date;
}

function checkInt(value, field, min, max, errors, { required = true } = {}) {
  if (value === undefined || value === null) {
    if (required) errors.push(`${field} is required.`);
    return null;
  }
  if (!Number.isInteger(value) || value < min || value > max) {
    errors.push(`${field} must be a whole number between ${min} and ${max}.`);
    return null;
  }
  return value;
}

function checkNumber(value, field, min, max, errors) {
  if (typeof value !== 'number' || Number.isNaN(value) || value < min || value > max) {
    errors.push(`${field} must be a number between ${min} and ${max}.`);
    return null;
  }
  return value;
}

function checkChoice(value, field, choices, errors, fallback) {
  if (value === undefined && fallback !== undefined) return fallback;
  if (!choices.includes(value)) {
    errors.push(`${field} must be one of: ${choices.join(', ')}.`);
    return null;
  }
  return value;
}

function checkTime(value, field, errors, fallback) {
  if (value === undefined && fallback !== undefined) return fallback;
  if (!isTime(value)) {
    errors.push(`${field} must be a time in the format HH:mm (24-hour).`);
    return null;
  }
  return value;
}

function checkNotes(value, errors) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > 200) {
    errors.push('notes must be text of 200 characters or fewer.');
    return '';
  }
  return value.trim();
}

// ---------- One validator per record type ----------

const validators = {
  activities(body, errors, now) {
    const date = checkDate(body, errors, now);
    const steps = checkInt(body.steps, 'steps', 0, 100000, errors);
    const calories = checkInt(body.calories, 'calories', 0, 10000, errors);
    const notes = checkNotes(body.notes, errors);
    if (errors.length) return null;
    return {
      date: toLocalDate(date),
      dateKey: date,
      steps,
      calories,
      notes,
    };
  },

  workouts(body, errors, now) {
    const date = checkDate(body, errors, now);
    const type = checkChoice(body.type, 'type', WORKOUT_TYPES, errors);
    const durationMinutes = checkInt(body.durationMinutes, 'durationMinutes', 1, 600, errors);
    const intensity = checkChoice(body.intensity, 'intensity', INTENSITIES, errors, 'moderate');
    const calories = checkInt(body.calories, 'calories', 0, 5000, errors, { required: false });
    const notes = checkNotes(body.notes, errors);
    if (errors.length) return null;
    return {
      date: toLocalDate(date),
      dateKey: date,
      type,
      durationMinutes,
      intensity,
      calories,
      notes,
      createdAt: now,
    };
  },

  water(body, errors, now) {
    const date = checkDate(body, errors, now);
    const time = checkTime(body.time, 'time', errors, '12:00');
    const amountMl = checkInt(body.amountMl, 'amountMl', 50, 2000, errors);
    if (errors.length) return null;
    const consumedAt = toLocalDate(date, time);
    if (consumedAt > now) {
      errors.push('The water record cannot be in the future.');
      return null;
    }
    return { date: consumedAt, dateKey: date, amountMl };
  },

  sleep(body, errors, now) {
    const date = checkDate(body, errors, now);
    const bedtime = checkTime(body.bedtime, 'bedtime', errors);
    const wakeTime = checkTime(body.wakeTime, 'wakeTime', errors);
    const quality = checkChoice(body.quality, 'quality', SLEEP_QUALITIES, errors, 'good');
    const notes = checkNotes(body.notes, errors);
    if (errors.length) return null;

    // The record belongs to the wake-up date. If the bedtime is not before
    // the wake-up time (e.g. 23:00 → 07:00), the sleep started the day before.
    const wake = toLocalDate(date, wakeTime);
    let bed = toLocalDate(date, bedtime);
    if (bed >= wake) bed = toLocalDate(addDays(date, -1), bedtime);
    const durationMinutes = Math.round((wake - bed) / 60000);

    if (wake > now) errors.push('The wake-up time cannot be in the future.');
    if (durationMinutes < 60) errors.push('Sleep must be at least 1 hour.');
    if (durationMinutes > 16 * 60) errors.push('Sleep cannot be longer than 16 hours.');
    if (errors.length) return null;

    return {
      date: toLocalDate(date),
      dateKey: date,
      bedtime: bed,
      wakeTime: wake,
      durationMinutes,
      quality,
      notes,
    };
  },

  bmi(body, errors, now) {
    const date = checkDate(body, errors, now);
    const time = checkTime(body.time, 'time', errors, '12:00');
    const heightCm = checkNumber(body.heightCm, 'heightCm', 100, 250, errors);
    const weightKg = checkNumber(body.weightKg, 'weightKg', 20, 300, errors);
    if (errors.length) return null;
    const measuredAt = toLocalDate(date, time);
    if (measuredAt > now) {
      errors.push('The BMI record cannot be in the future.');
      return null;
    }
    const bmi = calculateBmi(heightCm, weightKg);
    return {
      date: measuredAt,
      dateKey: date,
      heightCm,
      weightKg,
      bmi,
      category: bmiCategory(bmi),
    };
  },
};

/** BMI = weight (kg) ÷ height (m)², rounded to 1 decimal place. */
function calculateBmi(heightCm, weightKg) {
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

function bmiCategory(bmi) {
  if (bmi < 18.5) return 'underweight';
  if (bmi < 25) return 'healthy';
  if (bmi < 30) return 'overweight';
  return 'obese';
}

/**
 * Checks a request body for the given record type.
 * Returns { data } with the Firestore fields, or { errors } with messages.
 * [now] can be passed in for testing.
 */
function validateRecord(type, body, now = new Date()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['The request body must be a JSON object.'] };
  }
  const errors = [];
  const data = validators[type](body, errors, now);
  return errors.length ? { errors } : { data };
}

module.exports = {
  RECORD_TYPES,
  validateRecord,
  calculateBmi,
  bmiCategory,
};
