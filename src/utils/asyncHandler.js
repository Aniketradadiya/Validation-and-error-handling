/**
 * Wraps an Express route handler so rejected promises are forwarded to next(err)
 * and handled by the central error handler (required in Express 4).
 *
 * @param {import("express").RequestHandler} fn
 * @returns {import("express").RequestHandler}
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
