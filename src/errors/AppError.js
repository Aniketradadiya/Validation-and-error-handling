/**
 * Operational application error used to represent expected HTTP errors
 * (e.g. 400 Bad Request, 404 Not Found, 409 Conflict).
 */
export class AppError extends Error {
  /**
   * @param {number} statusCode - HTTP status code
   * @param {string} message - Safe, client-facing error message
   * @param {string} [code="APP_ERROR"] - Machine-readable error code
   * @param {Array<{ field: string, message: string }>} [details] - Optional structured error details
   */
  constructor(statusCode, message, code = "APP_ERROR", details = undefined) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, details = undefined, code = "BAD_REQUEST") {
    return new AppError(400, message, code, details);
  }

  static notFound(message = "Resource not found", code = "NOT_FOUND") {
    return new AppError(404, message, code);
  }

  static conflict(message = "Resource already exists", code = "CONFLICT") {
    return new AppError(409, message, code);
  }
}
