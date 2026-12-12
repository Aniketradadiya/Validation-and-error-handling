/**
 * Creates Express middleware that validates request parts (body, params, query)
 * against Zod schemas. On failure, forwards the ZodError to the central error handler.
 *
 * @param {{
 *   body?: import("zod").ZodTypeAny,
 *   params?: import("zod").ZodTypeAny,
 *   query?: import("zod").ZodTypeAny
 * }} schemas
 * @returns {import("express").RequestHandler}
 */
export function validate(schemas) {
  return (req, _res, next) => {
    const targets = ["params", "query", "body"];

    for (const target of targets) {
      const schema = schemas[target];
      if (!schema) continue;

      const result = schema.safeParse(req[target]);
      if (!result.success) {
        return next(result.error);
      }

      req[target] = result.data;
    }

    return next();
  };
}
