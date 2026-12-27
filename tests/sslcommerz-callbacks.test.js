const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  setupTestApp,
  makeUser,
  makeCategory,
  makeListing,
  shippingAddress,
  models: { Order, Payment, Notification },
  mongoose,
} = require("./helpers");

let base;
let cleanup;
const originalFetch = global.fetch;

const setup = async () => {
  if (!base) {
    ({ base, cleanup } = await setupTestApp());
  }
  return base;
};

// The gateway is mocked so localhost callbacks can be tested without IPN.
const installGatewayMock = () => {
  const initiationForms = [];
  global.fetch = async (input, init) => {
    const url = String(input);
    // Only intercept gateway calls; leave local HTTP test requests untouched.
    if (!url.includes("sslcommerz.com")) return originalFetch(input, init);
    if (url.includes("/gwprocess/v4/api.php")) {
      initiationForms.push(new URLSearchParams(init.body));
      return {
        ok: true,
        json: async () => ({
          status: "SUCCESS",
          GatewayPageURL: "https://sandbox.sslcommerz.com/gwprocess/v4/test.php",
        }),
      };
    }
    if (url.includes("/validator/api/validationserverAPI.php")) {
      const valId = new URL(url).searchParams.get("val_id");
      if (valId === "val_good") {
        return {
          ok: true,
          json: async () => ({
            status: "VALID",
            tran_id: "ssl_callback_ok",
            amount: "5000.00",
            currency: "BDT",
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ status: "INVALID", failedreason: "Invalid val_id" }),
      };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };
  return initiationForms;
};

const postForm = (path, fields) =>
  fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
    redirect: "manual",
  });

test.after(async () => {
  global.fetch = originalFetch;
  if (cleanup) await cleanup();
});

test("initiation points gateway callbacks at the server, not the client", async () => {
  const url = await setup();
  const buyer = await makeUser();
  const seller = await makeUser({ role: "seller", sellerStatus: "approved" });
  const category = await makeCategory();
  const listing = await makeListing(seller._id, category._id);
  const order = await Order.create({
    buyerId: buyer._id,
    sellerId: seller._id,
    listingId: listing._id,
    amount: listing.price,
    status: "pending",
    paymentStatus: "unpaid",
    shippingAddress,
  });
  const forms = installGatewayMock();

  // Authenticate through our custom login/register flow? BetterAuth needs a real
  // password account; here we create the credential directly with the same hash.
  const { hashPassword } = require("better-auth/crypto");
  await mongoose.connection.db.collection("accounts").insertOne({
    userId: buyer._id,
    providerId: "credential",
    accountId: buyer._id.toString(),
    password: await hashPassword("Pass123"),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const loginRes = await fetch(url + "/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: buyer.email, password: "Pass123" }),
  });
  assert.equal(loginRes.status, 200);
  const { data: { token } } = await loginRes.json();

  const res = await fetch(url + "/api/v1/payments/sslcommerz/initiate", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ orderId: order._id.toString() }),
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.data.gateway, "sslcommerz");
  const form = forms[forms.length - 1];
  assert.equal(form.get("success_url"), "http://localhost:5000/api/v1/payments/sslcommerz/success");
  assert.equal(form.get("fail_url"), "http://localhost:5000/api/v1/payments/sslcommerz/fail");
  assert.equal(form.get("cancel_url"), "http://localhost:5000/api/v1/payments/sslcommerz/cancel");
  assert.equal(form.get("ipn_url"), "http://localhost:5000/api/v1/payments/sslcommerz/ipn");
  assert.equal(form.get("tran_id"), body.data.transactionId);

  // Store validation for the next callback test.
  global.__testOrderId = order._id.toString();
  global.__testTranId = body.data.transactionId;
});

test("success callback verifies val_id with the gateway and confirms/paid without IPN", async () => {
  await setup();
  installGatewayMock();
  const tranId = global.__testTranId;
  const orderId = global.__testOrderId;

  // Point the created payment at the mocked validation tran_id.
  await Payment.updateOne({ transactionId: tranId }, { transactionId: "ssl_callback_ok" });

  const res = await postForm("/api/v1/payments/sslcommerz/success", {
    tran_id: "ssl_callback_ok",
    val_id: "val_good",
    status: "VALID",
    amount: "5000.00",
    currency: "BDT",
  });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), `http://localhost:3000/payment/success?orderId=${orderId}`);

  const order = await Order.findById(orderId).lean();
  assert.equal(order.status, "confirmed");
  assert.equal(order.paymentStatus, "paid");
  const payment = await Payment.findOne({ transactionId: "ssl_callback_ok" }).lean();
  assert.equal(payment.status, "paid");

  // Both buyer and seller are notified for the payment (v1: payment entityId = paymentId).
  const notifications = await Notification.find({ type: "payment" }).lean();
  assert.ok(notifications.some((n) => n.entityId.toString() === payment._id.toString()));
});

test("forged POST with a fake val_id redirects to client and changes nothing", async () => {
  await setup();
  installGatewayMock();
  const buyer = await makeUser();
  const seller = await makeUser({ role: "seller", sellerStatus: "approved" });
  const category = await makeCategory();
  const listing = await makeListing(seller._id, category._id);
  const order = await Order.create({
    buyerId: buyer._id,
    sellerId: seller._id,
    listingId: listing._id,
    amount: listing.price,
    status: "pending",
    paymentStatus: "unpaid",
    shippingAddress,
  });
  await Payment.create({
    orderId: order._id,
    transactionId: "ssl_forged",
    amount: order.amount,
    method: "sslcommerz",
    status: "pending",
    gatewayResponse: { sslcommerzMode: "sandbox" },
  });

  const res = await postForm("/api/v1/payments/sslcommerz/success", {
    tran_id: "ssl_forged",
    val_id: "val_fake",
    status: "VALID",
    amount: "5000.00",
    currency: "BDT",
  });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), `http://localhost:3000/payment/fail?orderId=${order._id}`);
  assert.equal((await Order.findById(order._id).lean()).status, "pending");
  assert.equal((await Order.findById(order._id).lean()).paymentStatus, "unpaid");
  assert.equal((await Payment.findOne({ transactionId: "ssl_forged" }).lean()).status, "pending");
});

test("fail/cancel require a matching pending tran_id and redirect to client", async () => {
  await setup();
  installGatewayMock();
  const buyer = await makeUser();
  const seller = await makeUser({ role: "seller", sellerStatus: "approved" });
  const category = await makeCategory();
  const listing = await makeListing(seller._id, category._id);
  const order = await Order.create({
    buyerId: buyer._id,
    sellerId: seller._id,
    listingId: listing._id,
    amount: listing.price,
    status: "pending",
    paymentStatus: "unpaid",
    shippingAddress,
  });
  await Payment.create({
    orderId: order._id,
    transactionId: "ssl_cancel_me",
    amount: order.amount,
    method: "sslcommerz",
    status: "pending",
    gatewayResponse: { sslcommerzMode: "sandbox" },
  });

  const unknown = await postForm("/api/v1/payments/sslcommerz/cancel", {
    tran_id: "ssl_does_not_exist",
    status: "CANCELLED",
  });
  assert.equal(unknown.status, 303);
  assert.equal(unknown.headers.get("location"), "http://localhost:3000/payment/cancel");

  const res = await postForm("/api/v1/payments/sslcommerz/cancel", {
    tran_id: "ssl_cancel_me",
    status: "CANCELLED",
  });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), `http://localhost:3000/payment/cancel?orderId=${order._id}`);
  assert.equal((await Payment.findOne({ transactionId: "ssl_cancel_me" }).lean()).status, "failed");
});
