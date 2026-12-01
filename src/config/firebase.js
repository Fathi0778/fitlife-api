const path = require('path');
const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

/**
 * Loads the service account used by the Firebase Admin SDK.
 * - On a hosting service, the JSON is stored in FIREBASE_SERVICE_ACCOUNT.
 * - Locally, it is read from the key file (never committed to git).
 */
function loadCredential() {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    return cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT));
  }
  const keyPath = path.resolve(
    process.env.GOOGLE_APPLICATION_CREDENTIALS || './serviceAccountKey.json'
  );
  return cert(require(keyPath));
}

if (getApps().length === 0) {
  initializeApp({ credential: loadCredential() });
}

const db = getFirestore();
const auth = getAuth();

module.exports = { db, auth };