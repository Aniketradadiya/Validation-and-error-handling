# Validation and Error Handling API (Task 02)

A Node.js & Express REST API implementing strict schema validation on request inputs and a single central error handler that converts all errors into clean, consistent JSON responses without exposing stack traces.

## What Was Built

- **Schema Validation (`src/middleware/validate.js`, `src/schemas/userSchemas.js`)**
  - Uses [Zod](https://zod.dev/) to validate `body` and `params` before route handlers run.
  - Enforces required fields, data types, string trimming/normalization, ranges, enums, and rejects unknown fields (`.strict()`).
  - Forwards any validation failure (`ZodError`) to the central error handler.

- **One Central Error Handler (`src/middleware/errorHandler.js`, `src/errors/AppError.js`)**
  - Every error in the app—schema validation failures, malformed JSON bodies, payload-too-large errors, unknown routes (`notFoundHandler`), operational errors (`AppError`), and unexpected exceptions—is processed in one Express error middleware (`errorHandler`).
  - Returns a uniform JSON structure:
    ```json
    {
      "success": false,
      "error": {
        "code": "ERROR_CODE",
        "message": "Clear human-readable message",
        "details": [
          { "field": "email", "message": "Email must be a valid email address" }
        ]
      }
    }
    ```

- **No Stack Traces in Responses**
  - Stack traces (`err.stack`) and internal error messages for unexpected 500 errors are never included in HTTP responses. Unexpected errors are logged server-side via `console.error`, while clients receive a safe `500` JSON response.

- **Users CRUD API (`src/routes/userRoutes.js`)**
  - `GET /` — API overview & endpoints
  - `GET /health` — Health check
  - `GET /api/users` — List all users
  - `GET /api/users/:id` — Get a user by positive integer ID
  - `POST /api/users` — Create a user (with body validation & duplicate email check)
  - `PUT /api/users/:id` — Replace a user (full body validation)
  - `PATCH /api/users/:id` — Partially update a user (requires at least one valid field)
  - `DELETE /api/users/:id` — Delete a user

## Design Decisions

1. **Zod for schema validation**: Provides declarative schemas, type coercion/normalization (e.g., trimming strings, lowercasing emails), `.strict()` unknown-key rejection, and structured `issues` that map cleanly to field-level JSON errors.
2. **All errors flow through one middleware**: `validate()` calls `next(result.error)` instead of sending a response directly, and `notFoundHandler` calls `next(AppError.notFound(...))`. This guarantees a single formatting pipeline and eliminates duplicate error-response logic.
3. **Zero stack traces in any environment**: Even if `NODE_ENV` is unset or `development`, API responses never attach `stack` so bad requests and server failures always return clean JSON.
4. **`asyncHandler` wrapper**: Express 4 does not automatically catch rejected promises in `async` route handlers, so `src/utils/asyncHandler.js` forwards async errors to `next(err)`.
5. **In-memory data store**: Keeps the project self-contained with zero database setup required to run or test.

## Project Structure

```text
src/
  app.js                     # Express app setup and middleware wiring
  server.js                  # HTTP server entry point and graceful shutdown
  errors/
    AppError.js              # Operational HTTP error class
  middleware/
    validate.js              # Reusable Zod validation middleware
    errorHandler.js          # 404 handler and single central error handler
  routes/
    userRoutes.js            # /api/users CRUD routes
  schemas/
    userSchemas.js           # Zod schemas for request bodies and route params
  utils/
    asyncHandler.js          # Express 4 async error wrapper
test/
  api.test.js                # Integration tests using node:test
```

## How to Run

### Prerequisites
- Node.js 18+ (tested on Node v20)

### Install & Start

```bash
npm install
npm start
```

For development with auto-reload:

```bash
npm run dev
```

The server listens on `http://localhost:3000` by default (configurable via `PORT`).

### Run Tests

```bash
npm test
```

## Example Requests & Error Responses

### Create a valid user (`201 Created`)

```bash
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@example.com","age":25}'
```

### Validation error (`400 Bad Request`)

```bash
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"name":"A","email":"bad-email"}'
```

Response:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "name", "message": "Name must be at least 2 characters" },
      { "field": "email", "message": "Email must be a valid email address" }
    ]
  }
}
```

### Malformed JSON (`400 Bad Request`)

```bash
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -d '{"name": "Alice",'
```

Response:

```json
{
  "success": false,
  "error": {
    "code": "INVALID_JSON",
    "message": "Malformed JSON in request body"
  }
}
```
