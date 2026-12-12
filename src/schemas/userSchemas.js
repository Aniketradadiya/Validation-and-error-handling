import { z } from "zod";

const bodyObjectErrors = {
  required_error: "Request body is required and must be a JSON object",
  invalid_type_error: "Request body must be a JSON object",
};

const nameField = z
  .string({
    required_error: "Name is required",
    invalid_type_error: "Name must be a string",
  })
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(100, "Name must be at most 100 characters");

const emailField = z
  .string({
    required_error: "Email is required",
    invalid_type_error: "Email must be a string",
  })
  .trim()
  .email("Email must be a valid email address")
  .toLowerCase();

const ageField = z
  .number({
    invalid_type_error: "Age must be a number",
  })
  .int("Age must be a whole number")
  .min(13, "Age must be at least 13")
  .max(120, "Age must be at most 120");

const roleField = z.enum(["user", "admin"], {
  errorMap: () => ({ message: "Role must be either 'user' or 'admin'" }),
});

export const createUserSchema = z
  .object(
    {
      name: nameField,
      email: emailField,
      age: ageField.optional(),
      role: roleField.optional().default("user"),
    },
    bodyObjectErrors
  )
  .strict();

export const updateUserSchema = z
  .object(
    {
      name: nameField.optional(),
      email: emailField.optional(),
      age: ageField.optional(),
      role: roleField.optional(),
    },
    bodyObjectErrors
  )
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const userIdParamSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/, "User ID must be a positive integer")
    .transform(Number),
});
