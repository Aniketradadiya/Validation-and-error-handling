import express from "express";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createUserRouter } from "./routes/userRoutes.js";

/**
 * Builds and configures the Express application.
 *
 * @returns {import("express").Express}
 */
export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        name: "Validation and Error Handling API",
        endpoints: {
          health: "GET /health",
          listUsers: "GET /api/users",
          getUser: "GET /api/users/:id",
          createUser: "POST /api/users",
          replaceUser: "PUT /api/users/:id",
          updateUser: "PATCH /api/users/:id",
          deleteUser: "DELETE /api/users/:id",
        },
      },
    });
  });

  app.get("/health", (_req, res) => {
    res.status(200).json({
      success: true,
      data: { status: "ok" },
    });
  });

  app.use("/api/users", createUserRouter());

  // Unmatched routes and all errors flow through the single central error handler
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
