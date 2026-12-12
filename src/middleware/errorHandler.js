import { ZodError } from "zod";
import { AppError } from "../errors/AppError.js";

/**
 * Formats Zod validation issues into clean, client-friendly field errors.
 *
 * @param {ZodError} zodError
 * @returns {Array<{ field: string, message: string }>}
 */
function formatZodIssues(zodError) {
  return zodError.issues.map((issue) => {
    const field =
      issue.path.length > 0
        ? issue.path.join(".")
        : issue.code === "unrecognized_keys" && Array.isArray(issue.keys)
          ? issue.keys.join(", ")
          : "body";

    return {
      field,
      message: issue.message,
    };
  });
}

/**
 * Builds the standardized JSON error payload without any stack traces.
 *
 * @param {string} code
 * @param {string} message
 * @param {Array<{ field: string, message: string }>} [details]
 */
function buildErrorResponse(code, message, details = undefined) {
  const errorPayload = { code, message };

  if (details && details.length > 0) {
    errorPayload.details = details;
  }

  return {
    success: false,
    error: errorPayload,
  };
}

/**
 * Catches unmatched routes and forwards a 404 AppError to the central error handler.
 */
export function notFoundHandler(req, _res, next) {
  next(
    AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`, "ROUTE_NOT_FOUND")
  );
}

/**
 * Central Express error-handling middleware.
 * Every error in the application flows through here and is converted into
 * a consistent JSON response with no stack traces exposed.
 */
export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // 1. Schema validation errors (Zod)
  if (err instanceof ZodError) {
    return res
      .status(400)
      .json(
        buildErrorResponse(
          "VALIDATION_ERROR",
          "Request validation failed",
          formatZodIssues(err)
        )
      );
  }

  // 2. Malformed JSON in request body (from express.json)
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res
      .status(400)
      .json(
        buildErrorResponse("INVALID_JSON", "Malformed JSON in request body")
      );
  }

  // 3. Request payload exceeds configured size limit
  if (err?.type === "entity.too.large") {
    return res
      .status(413)
      .json(
        buildErrorResponse("PAYLOAD_TOO_LARGE", "Request body exceeds size limit")
      );
  }

  // 4. Expected operational application errors
  if (err instanceof AppError) {
    return res
      .status(err.statusCode)
      .json(buildErrorResponse(err.code, err.message, err.details));
  }

  // 5. Unexpected / unhandled errors: log internally, never expose stack traces or internals
  console.error(`[Unhandled Error] ${req.method} ${req.originalUrl}:`, err);

  return res
    .status(500)
    .json(
      buildErrorResponse(
        "INTERNAL_SERVER_ERROR",
        "An unexpected error occurred"
      )
    );
}
