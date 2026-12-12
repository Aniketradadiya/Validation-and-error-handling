import { Router } from "express";
import { AppError } from "../errors/AppError.js";
import { validate } from "../middleware/validate.js";
import {
  createUserSchema,
  updateUserSchema,
  userIdParamSchema,
} from "../schemas/userSchemas.js";
import { asyncHandler } from "../utils/asyncHandler.js";

/**
 * Creates the user router with an isolated in-memory store per app instance.
 *
 * @returns {import("express").Router}
 */
export function createUserRouter() {
  const router = Router();
  const users = [];
  let nextId = 1;

  function findUserIndexOrThrow(id) {
    const index = users.findIndex((u) => u.id === id);
    if (index === -1) {
      throw AppError.notFound(`User with ID ${id} not found`, "USER_NOT_FOUND");
    }
    return index;
  }

  function ensureUniqueEmail(email, excludeId = null) {
    const duplicate = users.some(
      (u) => u.email === email && u.id !== excludeId
    );
    if (duplicate) {
      throw AppError.conflict(
        `A user with email '${email}' already exists`,
        "EMAIL_ALREADY_EXISTS"
      );
    }
  }

  // GET /api/users - List all users
  router.get(
    "/",
    asyncHandler(async (_req, res) => {
      res.status(200).json({
        success: true,
        data: users,
      });
    })
  );

  // GET /api/users/:id - Get a single user by ID
  router.get(
    "/:id",
    validate({ params: userIdParamSchema }),
    asyncHandler(async (req, res) => {
      const userIndex = findUserIndexOrThrow(req.params.id);

      res.status(200).json({
        success: true,
        data: users[userIndex],
      });
    })
  );

  // POST /api/users - Create a new user
  router.post(
    "/",
    validate({ body: createUserSchema }),
    asyncHandler(async (req, res) => {
      const { name, email, age, role } = req.body;
      ensureUniqueEmail(email);

      const now = new Date().toISOString();
      const newUser = {
        id: nextId++,
        name,
        email,
        ...(age !== undefined ? { age } : {}),
        role,
        createdAt: now,
        updatedAt: now,
      };

      users.push(newUser);

      res.status(201).json({
        success: true,
        data: newUser,
      });
    })
  );

  // PUT /api/users/:id - Replace an existing user
  router.put(
    "/:id",
    validate({ params: userIdParamSchema, body: createUserSchema }),
    asyncHandler(async (req, res) => {
      const userIndex = findUserIndexOrThrow(req.params.id);
      const { name, email, age, role } = req.body;
      ensureUniqueEmail(email, req.params.id);

      const existing = users[userIndex];
      const replacedUser = {
        id: existing.id,
        name,
        email,
        ...(age !== undefined ? { age } : {}),
        role,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      };
      users[userIndex] = replacedUser;

      res.status(200).json({
        success: true,
        data: replacedUser,
      });
    })
  );

  // PATCH /api/users/:id - Partially update an existing user
  router.patch(
    "/:id",
    validate({ params: userIdParamSchema, body: updateUserSchema }),
    asyncHandler(async (req, res) => {
      const userIndex = findUserIndexOrThrow(req.params.id);
      const updates = req.body;

      if (updates.email) {
        ensureUniqueEmail(updates.email, req.params.id);
      }

      const updatedUser = {
        ...users[userIndex],
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      users[userIndex] = updatedUser;

      res.status(200).json({
        success: true,
        data: updatedUser,
      });
    })
  );

  // DELETE /api/users/:id - Delete a user
  router.delete(
    "/:id",
    validate({ params: userIdParamSchema }),
    asyncHandler(async (req, res) => {
      const userIndex = findUserIndexOrThrow(req.params.id);
      const [deletedUser] = users.splice(userIndex, 1);

      res.status(200).json({
        success: true,
        data: deletedUser,
      });
    })
  );

  return router;
}
