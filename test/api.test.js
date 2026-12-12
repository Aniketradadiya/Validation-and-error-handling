import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createApp } from "../src/app.js";
import { errorHandler } from "../src/middleware/errorHandler.js";

function assertNoStackTrace(payload, rawBody) {
  assert.equal("stack" in payload, false, "Top-level payload must not contain stack");
  assert.equal(
    "stack" in (payload.error ?? {}),
    false,
    "Error payload must not contain stack"
  );
  assert.equal(
    rawBody.includes("node:internal") ||
      rawBody.includes("node_modules") ||
      /\bat\s+\S+\s*\(/.test(rawBody),
    false,
    "Response body must not leak stack trace text"
  );
}

describe("Validation and Central Error Handling API", () => {
  let server;
  let baseUrl;

  before(async () => {
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it("GET / returns API overview and endpoints", async () => {
    const res = await fetch(`${baseUrl}/`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.name, "Validation and Error Handling API");
    assert.ok(body.data.endpoints);
  });

  it("GET /health returns 200 ok", async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.deepEqual(body, {
      success: true,
      data: { status: "ok" },
    });
  });

  it("POST /api/users creates a user with valid input and normalizes fields", async () => {
    const res = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "  Alice Johnson  ",
        email: "ALICE@Example.com",
        age: 28,
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(body.success, true);
    assert.equal(body.data.id, 1);
    assert.equal(body.data.name, "Alice Johnson");
    assert.equal(body.data.email, "alice@example.com");
    assert.equal(body.data.age, 28);
    assert.equal(body.data.role, "user");
  });

  it("POST /api/users rejects empty object with 400 VALIDATION_ERROR and field details", async () => {
    const res = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, "VALIDATION_ERROR");
    assert.equal(body.error.message, "Request validation failed");
    assert.ok(Array.isArray(body.error.details));
    assert.deepEqual(
      body.error.details.map((d) => d.field),
      ["name", "email"]
    );
    assertNoStackTrace(body, raw);
  });

  it("POST /api/users rejects invalid field types, formats, and unknown keys", async () => {
    const res = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "A",
        email: "not-an-email",
        age: 10.5,
        role: "superadmin",
        extraField: true,
      }),
    });
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, "VALIDATION_ERROR");
    assert.ok(body.error.details.length >= 4);
    assertNoStackTrace(body, raw);
  });

  it("POST /api/users rejects missing body (no Content-Type) with 400 VALIDATION_ERROR", async () => {
    const res = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
    });
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, "VALIDATION_ERROR");
    assert.deepEqual(
      body.error.details.map((d) => d.field),
      ["name", "email"]
    );
    assertNoStackTrace(body, raw);
  });

  it("POST /api/users rejects non-object JSON body (array)", async () => {
    const res = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(["Alice", "alice@example.com"]),
    });
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, "VALIDATION_ERROR");
    assertNoStackTrace(body, raw);
  });

  it("POST /api/users rejects malformed JSON syntax with 400 INVALID_JSON", async () => {
    const res = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{ "name": "Bob", ',
    });
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 400);
    assert.deepEqual(body, {
      success: false,
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON in request body",
      },
    });
    assertNoStackTrace(body, raw);
  });

  it("POST /api/users rejects duplicate email with 409 EMAIL_ALREADY_EXISTS", async () => {
    const res = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Alice Duplicate",
        email: "alice@example.com",
      }),
    });
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 409);
    assert.equal(body.success, false);
    assert.equal(body.error.code, "EMAIL_ALREADY_EXISTS");
    assertNoStackTrace(body, raw);
  });

  it("GET /api/users/:id validates route params and returns 400 for invalid ID", async () => {
    const res = await fetch(`${baseUrl}/api/users/abc`);
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, "VALIDATION_ERROR");
    assert.equal(body.error.details[0].field, "id");
    assertNoStackTrace(body, raw);
  });

  it("GET /api/users/:id returns 404 when user does not exist", async () => {
    const res = await fetch(`${baseUrl}/api/users/999`);
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 404);
    assert.equal(body.success, false);
    assert.equal(body.error.code, "USER_NOT_FOUND");
    assertNoStackTrace(body, raw);
  });

  it("PUT /api/users/:id validates full body and replaces user when valid", async () => {
    const badPut = await fetch(`${baseUrl}/api/users/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Only Name" }),
    });
    const badPutRaw = await badPut.text();
    const badPutBody = JSON.parse(badPutRaw);

    assert.equal(badPut.status, 400);
    assert.equal(badPutBody.error.code, "VALIDATION_ERROR");
    assertNoStackTrace(badPutBody, badPutRaw);

    const goodPut = await fetch(`${baseUrl}/api/users/1`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Alice Updated",
        email: "alice.updated@example.com",
        age: 30,
        role: "admin",
      }),
    });
    const goodPutBody = await goodPut.json();

    assert.equal(goodPut.status, 200);
    assert.equal(goodPutBody.data.name, "Alice Updated");
    assert.equal(goodPutBody.data.email, "alice.updated@example.com");
    assert.equal(goodPutBody.data.age, 30);
    assert.equal(goodPutBody.data.role, "admin");
  });

  it("PATCH /api/users/:id rejects empty update body with 400", async () => {
    const res = await fetch(`${baseUrl}/api/users/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, "VALIDATION_ERROR");
    assertNoStackTrace(body, raw);
  });

  it("PATCH /api/users/:id updates valid fields and DELETE /api/users/:id deletes user", async () => {
    const patchRes = await fetch(`${baseUrl}/api/users/1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "admin", age: 29 }),
    });
    const patchBody = await patchRes.json();

    assert.equal(patchRes.status, 200);
    assert.equal(patchBody.success, true);
    assert.equal(patchBody.data.role, "admin");
    assert.equal(patchBody.data.age, 29);

    const deleteRes = await fetch(`${baseUrl}/api/users/1`, {
      method: "DELETE",
    });
    const deleteBody = await deleteRes.json();

    assert.equal(deleteRes.status, 200);
    assert.equal(deleteBody.success, true);
    assert.equal(deleteBody.data.id, 1);

    const getAfterDelete = await fetch(`${baseUrl}/api/users/1`);
    assert.equal(getAfterDelete.status, 404);
  });

  it("Unknown routes return 404 ROUTE_NOT_FOUND via central error handler", async () => {
    const res = await fetch(`${baseUrl}/api/non-existent`);
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 404);
    assert.equal(body.success, false);
    assert.equal(body.error.code, "ROUTE_NOT_FOUND");
    assertNoStackTrace(body, raw);
  });

  it("Unexpected errors return 500 without leaking internal messages or stack traces", async () => {
    const testApp = express();
    testApp.get("/boom", () => {
      throw new Error("Sensitive internal database failure");
    });
    testApp.use(errorHandler);

    const boomServer = await new Promise((resolve) => {
      const s = testApp.listen(0, () => resolve(s));
    });

    try {
      const { port } = boomServer.address();
      const res = await fetch(`http://127.0.0.1:${port}/boom`);
      const raw = await res.text();
      const body = JSON.parse(raw);

      assert.equal(res.status, 500);
      assert.deepEqual(body, {
        success: false,
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected error occurred",
        },
      });
      assert.equal(raw.includes("Sensitive internal"), false);
      assertNoStackTrace(body, raw);
    } finally {
      await new Promise((resolve, reject) => {
        boomServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});
