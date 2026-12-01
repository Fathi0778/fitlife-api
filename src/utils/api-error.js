/**
 * An error with an HTTP status code and a message that is safe to show
 * to the client. Any other error is reported as a generic 500.
 */
class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }

  static badRequest(message, details) {
    return new ApiError(400, message, details);
  }

  static unauthorized(message = 'Missing or invalid authentication token.') {
    return new ApiError(401, message);
  }

  static notFound(message = 'The requested resource was not found.') {
    return new ApiError(404, message);
  }
}

module.exports = ApiError;