const ApiError = require('../utils/api-error');

/** 404 for any route that does not exist. */
function notFound(req, res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found.`));
}

/**
 * Sends every error as JSON in the same shape:
 * { "error": { "status": 400, "message": "...", "details": [...] } }
 * Unexpected errors are logged on the server but hidden from the client.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Invalid JSON in the request body.
  if (err.type === 'entity.parse.failed') {
    err = ApiError.badRequest('The request body is not valid JSON.');
  }

  const status = err instanceof ApiError ? err.status : 500;
  if (status === 500) {
    console.error('Unexpected error:', err);
  }

  const body = {
    status,
    message:
      status === 500 ? 'Something went wrong on the server.' : err.message,
  };
  if (err.details) body.details = err.details;

  res.status(status).json({ error: body });
}

module.exports = { notFound, errorHandler };