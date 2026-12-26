const { test } = require("node:test");
const assert = require("node:assert/strict");
const { hashPassword } = require("better-auth/crypto");
const {
  setupTestApp,
  makeUser,
  makeCategory,
  makeListing,
  shippingAddress,
  models: { Order, Payment },
  mongoose,
} = require("./helpers");

let base;
let cleanup;
const originalFetch = global.fetch;

const setup = async () => {
  if (!base) ({ base, cleanup } = await setupTestApp());
  return base;
};

const mockGateway = () => {
  const forms = [];
  global.fetch = async (input, init) => {
    const url = String(input);
    if (!url.includes("sslcommerz.com")) return originalFetch(input, init);
    if (url.includes("/gwprocess/v4/api.php")) {
      const form = new URLSearchParams(init.body);
      forms.push(form);
      return { ok: true, json: async () => ({ status: "SUCCESS", GatewayPageURL: "https://sandbox.sslcommerz.com/pay" }) };
    }
    if (url.includes("/validator/api/validationserverAPI.php")) {
      const valId = new URL(url).searchParams.get("val_id");
      if (valId === "val_valid") {
        return {
          ok: true,
          json: async () => ({
            status: "VALID",
            tran_id: global.__retryTranId,
            amount: "5000.00",
            currency: "BDT",
          }),
        };
      }
      return { ok: true, json: async () => ({ status: "INVALID", failedreason: "Invalid val_id" }) };
    }
    throw new Error(`Unexpected gateway call: ${url}`);
  };
  return forms;
};

test.after(async () => {
  global.fetch = originalFetch;
  if (cleanup) await cleanup();
});

test("retry supersedes pending payment; one late success settles the order", async () => {
  const url = await setup();
  const forms = mockGateway();

  const buyer = await makeUser();
  const seller = await makeUser({ role: "seller", sellerStatus: "approved" });
  const category = await makeCategory();
  const listing = await makeListing(seller._id, category._id, { price: 5000 });
  const order = await Order.create({
    buyerId: buyer._id,
    sellerId: seller._id,
    listingId: listing._id,
    amount: listing.price,
    status: "pending",
    paymentStatus: "unpaid",
    shippingAddress,
  });

  await mongoose.connection.db.collection("accounts").insertOne({
    userId: buyer._id,
    providerId: "credential",
    accountId: buyer._id.toString(),
    password: await hashPassword("Pass123"),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const login = await fetch(url + "/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: buyer.email, password: "Pass123" }),
  });
  const { data: { token } } = await login.json();

  const initiate = () =>
    fetch(url + "/api/v1/payments/sslcommerz/initiate", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderId: order._id.toString() }),
    });

  const first = await initiate();
  assert.equal(first.status, 201);
  const firstBody = (await first.json()).data;

  const second = await initiate();
  assert.equal(second.status, 201);
  const secondBody = (await second.json()).data;
  assert.notEqual(firstBody.transactionId, secondBody.transactionId);

  // First attempt is marked failed (superseded), second is pending.
  assert.equal((await Payment.findOne({ transactionId: firstBody.transactionId }).lean()).status, "failed");
  assert.equal((await Payment.findOne({ transactionId: secondBody.transactionId }).lean()).status, "pending");

  // A late success for the superseded payment is accepted while order is unpaid.
  global.__retryTranId = firstBody.transactionId;
  const callback = await fetch(url + "/api/v1/payments/sslcommerz/success", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ tran_id: firstBody.transactionId, val_id: "val_valid", status: "VALID" }).toString(),
    redirect: "manual",
  });
  assert.equal(callback.status, 303);
  assert.equal(callback.headers.get("location"), `http://localhost:3000/payment/success?orderId=${order._id}`);

  const settledOrder = await Order.findById(order._id).lean();
  assert.equal(settledOrder.status, "confirmed");
  assert.equal(settledOrder.paymentStatus, "paid");
  assert.equal(await Payment.countDocuments({ orderId: order._id, status: "paid" }), 1);
  assert.equal((await Payment.findOne({ transactionId: secondBody.transactionId }).lean()).status, "failed");

  // Third initiation is rejected because the order is already paid.
  const third = await initiate();
  assert.equal(third.status, 409);
  assert.equal(forms.length, 2);
});
