const { Timestamp } = require('firebase-admin/firestore');

/** Converts Firestore Timestamps into ISO date strings for JSON responses. */
function toJson(value) {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(toJson);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, toJson(inner)])
    );
  }
  return value;
}

/** A Firestore document as { id, ...fields }. */
function serializeDoc(doc) {
  return { id: doc.id, ...toJson(doc.data()) };
}

module.exports = { toJson, serializeDoc };
