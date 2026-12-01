const express = require('express');
const { FieldValue } = require('firebase-admin/firestore');
const { db } = require('../config/firebase');
const requireAuth = require('../middleware/auth');
const asyncHandler = require('../utils/async-handler');
const ApiError = require('../utils/api-error');
const { isDateKey } = require('../utils/dates');
const { serializeDoc } = require('../utils/serialize');
const { RECORD_TYPES, validateRecord } = require('../validation/records');

const router = express.Router();

// Every records route needs a logged-in user.
router.use(requireAuth);

/** Checks :type and returns its settings, e.g. { collection: 'water_records' }. */
function recordType(req) {
  const settings = RECORD_TYPES[req.params.type];
  if (!settings) {
    throw ApiError.notFound(
      `Unknown record type "${req.params.type}". Use one of: ${Object.keys(RECORD_TYPES).join(', ')}.`
    );
  }
  return settings;
}

/** users/{uid}/{collection}: users can only reach their own records. */
function userCollection(uid, settings) {
  return db.collection('users').doc(uid).collection(settings.collection);
}

function validateOrThrow(type, body) {
  const { data, errors } = validateRecord(type, body);
  if (errors) throw ApiError.badRequest('Validation failed.', errors);
  return data;
}

// GET /api/records/:type?from=2026-11-01&to=2026-11-30&limit=50
router.get(
  '/:type',
  asyncHandler(async (req, res) => {
    const settings = recordType(req);
    const { from, to } = req.query;
    const limit = Number(req.query.limit ?? 50);

    if (from !== undefined && !isDateKey(from)) {
      throw ApiError.badRequest('from must be a date in the format YYYY-MM-DD.');
    }
    if (to !== undefined && !isDateKey(to)) {
      throw ApiError.badRequest('to must be a date in the format YYYY-MM-DD.');
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw ApiError.badRequest('limit must be a whole number between 1 and 500.');
    }

    // Filtering and sorting on the single dateKey field needs no extra index.
    let query = userCollection(req.uid, settings);
    if (from) query = query.where('dateKey', '>=', from);
    if (to) query = query.where('dateKey', '<=', to);
    const snapshot = await query.orderBy('dateKey', 'desc').limit(limit).get();

    const records = snapshot.docs.map(serializeDoc);
    res.json({ type: req.params.type, count: records.length, records });
  })
);

// GET /api/records/:type/:id
router.get(
  '/:type/:id',
  asyncHandler(async (req, res) => {
    const settings = recordType(req);
    const doc = await userCollection(req.uid, settings).doc(req.params.id).get();
    if (!doc.exists) throw ApiError.notFound('Record not found.');
    res.json(serializeDoc(doc));
  })
);

// POST /api/records/:type
router.post(
  '/:type',
  asyncHandler(async (req, res) => {
    const settings = recordType(req);
    const data = validateOrThrow(req.params.type, req.body);
    const collection = userCollection(req.uid, settings);

    // Activities and sleep use the date as the ID (one record per day),
    // like the mobile app. Saving again for the same day updates it.
    const ref = settings.idIsDate ? collection.doc(data.dateKey) : collection.doc();
    const existed = settings.idIsDate && (await ref.get()).exists;

    await ref.set(
      { ...data, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );

    const saved = await ref.get();
    res.status(existed ? 200 : 201).json(serializeDoc(saved));
  })
);

// PUT /api/records/:type/:id
router.put(
  '/:type/:id',
  asyncHandler(async (req, res) => {
    const settings = recordType(req);
    const data = validateOrThrow(req.params.type, req.body);
    const ref = userCollection(req.uid, settings).doc(req.params.id);

    const existing = await ref.get();
    if (!existing.exists) throw ApiError.notFound('Record not found.');

    if (settings.idIsDate && data.dateKey !== req.params.id) {
      throw ApiError.badRequest(
        'The date cannot be changed for this record type. Delete it and create a new one instead.'
      );
    }

    // Keep the original creation time for workouts.
    if (existing.get('createdAt')) delete data.createdAt;

    await ref.set(
      { ...data, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );

    const saved = await ref.get();
    res.json(serializeDoc(saved));
  })
);

// DELETE /api/records/:type/:id
router.delete(
  '/:type/:id',
  asyncHandler(async (req, res) => {
    const settings = recordType(req);
    const ref = userCollection(req.uid, settings).doc(req.params.id);
    const existing = await ref.get();
    if (!existing.exists) throw ApiError.notFound('Record not found.');

    await ref.delete();
    res.status(204).send();
  })
);

module.exports = router;
