const { auth } = require('../config/firebase');
const ApiError = require('../utils/api-error');

/**
 * Protects a route with Firebase Authentication.
 * The client sends the user's Firebase ID token in the header:
 *   Authorization: Bearer <idToken>
 * The token is verified with the Admin SDK and the user's uid is stored
 * in req.uid (and the email in req.email), so every request can only read
 * and change that user's own data.
 */
async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw ApiError.unauthorized();
    }

    const decoded = await auth.verifyIdToken(token);
    req.uid = decoded.uid;
    req.email = decoded.email;
    next();
  } catch (error) {
    next(
      error instanceof ApiError
        ? error
        : ApiError.unauthorized('Your session has expired. Please log in again.')
    );
  }
}

module.exports = requireAuth;