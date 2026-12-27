const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB } = require("../dist/config/db");

test("Mongo connection is shared, uses the requested network options, and retries after failure", async () => {
  const originalConnect = mongoose.connect;
  const originalReadyState = mongoose.connection.readyState;
  const originalError = console.error;
  const originalLog = console.log;
  let attempts = 0;
  let rejectFirstAttempt;
  const optionsSeen = [];

  mongoose.connect = (_url, options) => {
    attempts += 1;
    optionsSeen.push(options);
    mongoose.connection.readyState = 2;
    if (attempts === 1) {
      return new Promise((_resolve, reject) => {
        rejectFirstAttempt = reject;
      });
    }
    return Promise.resolve(mongoose);
  };
  console.error = () => {};
  console.log = () => {};

  try {
    const firstRequest = connectDB();
    const concurrentRequest = connectDB();
    assert.equal(attempts, 1);
    rejectFirstAttempt(Object.assign(new Error("synthetic connection failure"), {
      name: "MongoNetworkError",
    }));
    await assert.rejects(firstRequest, /synthetic connection failure/);
    await assert.rejects(concurrentRequest, /synthetic connection failure/);

    await connectDB();
    assert.equal(attempts, 2);
    assert.equal(optionsSeen[1].connectTimeoutMS, 30000);
    assert.equal(optionsSeen[1].serverSelectionTimeoutMS, 30000);
    assert.equal(optionsSeen[1].family, 4);
  } finally {
    mongoose.connect = originalConnect;
    console.error = originalError;
    console.log = originalLog;
    // Restore the mocked state without asking the real driver to open or close a socket.
    mongoose.connection.readyState = originalReadyState;
    delete globalThis.__bechedawMongoConnection;
  }
});
