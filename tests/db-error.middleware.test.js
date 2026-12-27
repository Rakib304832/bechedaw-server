const { test } = require("node:test");
const assert = require("node:assert/strict");
const { errorHandler } = require("../dist/middlewares/error.middleware");

test("database errors are logged and returned without driver details", () => {
  const error = Object.assign(
    new Error("Socket 'secureConnect' timed out after 10063ms (connectTimeoutMS: 10000)")
  );
  const logged = [];
  const originalError = console.error;
  let statusCode;
  let payload;
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      payload = body;
      return this;
    },
  };

  console.error = (...args) => logged.push(args);
  try {
    errorHandler(error, {}, response, () => {});
  } finally {
    console.error = originalError;
  }

  assert.equal(statusCode, 500);
  assert.equal(payload.message, "Internal server error");
  assert.doesNotMatch(JSON.stringify(payload), /secureConnect|private driver detail/);
  assert.equal(logged.length, 1);
});
