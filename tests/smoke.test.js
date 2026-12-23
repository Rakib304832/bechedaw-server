const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../dist/app");

let server;
let base;

const setup = async () => {
  if (!server) {
    server = createApp().listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  }
  return base;
};

test.after(() => {
  if (server) server.close();
});

test("GET /health and /api/v1/health return success envelope", async () => {
  const url = await setup();
  for (const path of ["/health", "/api/v1/health"]) {
    const res = await fetch(url + path);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.data.timestamp);
    assert.ok(["connected", "connecting", "disconnected"].includes(body.data.database));
  }
});

test("protected routes return 401 JSON without token", async () => {
  const url = await setup();
  for (const path of [
    "/api/v1/auth/me",
    "/api/v1/orders/mine",
    "/api/v1/users/me/profile",
    "/api/v1/notifications",
    "/api/v1/conversations",
  ]) {
    const res = await fetch(url + path);
    assert.equal(res.status, 401, path);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.message, "Authentication required");
  }
});

test("malformed bearer token returns 401 JSON", async () => {
  const url = await setup();
  const res = await fetch(url + "/api/v1/auth/me", {
    headers: { Authorization: "Bearer invalid.jwt.token" },
  });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.equal(body.message, "Invalid or expired token");
});

test("invalid register payload returns 400 validation JSON", async () => {
  const url = await setup();
  const res = await fetch(url + "/api/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "not-an-email" }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.match(body.message, /^Validation failed/);
});

test("unknown route returns 404 JSON", async () => {
  const url = await setup();
  const res = await fetch(url + "/api/v1/does-not-exist");
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.success, false);
});

test("security headers and x-powered-by disabled", async () => {
  const url = await setup();
  const res = await fetch(url + "/health");
  assert.equal(res.headers.get("x-powered-by"), null);
  assert.ok(res.headers.get("x-content-type-options"));
});

test("OpenAPI spec and docs viewer are served", async () => {
  const url = await setup();
  const specRes = await fetch(url + "/api/v1/openapi.json");
  assert.equal(specRes.status, 200);
  const spec = await specRes.json();
  assert.equal(spec.openapi, "3.0.3");
  assert.ok(spec.paths["/api/v1/conversations"]);
  assert.ok(spec.paths["/api/v1/notifications"]);

  const docsRes = await fetch(url + "/api/v1/docs");
  assert.equal(docsRes.status, 200);
  assert.match(docsRes.headers.get("content-type"), /text\/html/);
  const html = await docsRes.text();
  assert.match(html, /Bechedaw API/);
});
