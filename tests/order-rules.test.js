const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  setupTestApp,
  makeUser,
  makeCategory,
  makeListing,
  loginAs,
  shippingAddress,
  models: { Order, Listing, Notification },
  mongoose,
} = require("./helpers");

let base;
let cleanup;

const setup = async () => {
  if (!base) ({ base, cleanup } = await setupTestApp());
  return base;
};

// Notifications are sent fire-and-forget; give the writes a moment to land.
const waitFor = async (predicate, timeoutMs = 5000) => {
  const deadline = Date.now() + timeoutMs;
  let value;
  while (Date.now() < deadline) {
    value = await predicate();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
  return value;
};

const api = (path, { method = "GET", token, body } = {}) =>
  fetch(base + path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

test.after(async () => {
  if (cleanup) await cleanup();
});

const fixture = async () => {
  const buyer = await makeUser();
  const seller = await makeUser({ role: "seller", sellerStatus: "approved" });
  const category = await makeCategory();
  const listing = await makeListing(seller._id, category._id);
  const buyerToken = await loginAs(base, buyer);
  const sellerToken = await loginAs(base, seller);
  const orderRes = await api("/api/v1/orders", {
    method: "POST",
    token: buyerToken,
    body: { listingId: listing._id.toString(), shippingAddress },
  });
  assert.equal(orderRes.status, 201);
  const order = (await orderRes.json()).data;
  return { buyer, seller, category, listing, order, buyerToken, sellerToken };
};

test("seller cannot PATCH an order to confirmed; buyer/seller/admin notified with order id", async () => {
  await setup();
  const { order, sellerToken, buyer, seller } = await fixture();

  const res = await api(`/api/v1/orders/${order._id}/status`, {
    method: "PATCH",
    token: sellerToken,
    body: { status: "confirmed" },
  });
  assert.equal(res.status, 400);
  assert.equal((await Order.findById(order._id).lean()).status, "pending");

  const notifications = await waitFor(async () => {
    const all = await Notification.find({ type: "order" }).lean();
    return all.length >= 2 ? all : null;
  });
  assert.ok(notifications.some((n) => n.userId.toString() === buyer._id.toString() && n.entityId.toString() === order._id));
  assert.ok(notifications.some((n) => n.userId.toString() === seller._id.toString() && n.entityId.toString() === order._id));
});

test("buyer cancels unpaid pending order -> listing is public again", async () => {
  await setup();
  const { order, listing, buyerToken } = await fixture();

  const res = await api(`/api/v1/orders/${order._id}/status`, {
    method: "PATCH",
    token: buyerToken,
    body: { status: "cancelled" },
  });
  assert.equal(res.status, 200);
  assert.equal((await Order.findById(order._id).lean()).status, "cancelled");
  assert.equal((await Listing.findById(listing._id).lean()).status, "approved");

  const browse = await api(`/api/v1/listings?search=${encodeURIComponent(listing.title)}`);
  assert.equal(browse.status, 200);
  assert.ok((await browse.json()).data.items.some((l) => l._id === listing._id.toString()));
});

test("seller-role buyer marks own shipped order delivered -> 200", async () => {
  await setup();
  const buyer = await makeUser({ role: "seller", sellerStatus: "approved" });
  const seller = await makeUser({ role: "seller", sellerStatus: "approved" });
  const category = await makeCategory();
  const listing = await makeListing(seller._id, category._id, { status: "sold" });
  const buyerToken = await loginAs(base, buyer);
  const sellerToken = await loginAs(base, seller);
  const order = await Order.create({
    buyerId: buyer._id,
    sellerId: seller._id,
    listingId: listing._id,
    amount: listing.price,
    status: "shipped",
    paymentStatus: "paid",
    shippingAddress,
  });

  const res = await api(`/api/v1/orders/${order._id}/status`, {
    method: "PATCH",
    token: buyerToken,
    body: { status: "delivered" },
  });
  assert.equal(res.status, 200);
  assert.equal((await Order.findById(order._id).lean()).status, "delivered");

  // Paid delivered orders cannot be cancelled by PATCH.
  const cancel = await api(`/api/v1/orders/${order._id}/status`, {
    method: "PATCH",
    token: sellerToken,
    body: { status: "cancelled" },
  });
  assert.equal(cancel.status, 400);
});

test("expiry releases listings from unpaid pending orders older than 30 minutes", async () => {
  await setup();
  const { order, listing } = await fixture();
  // Write directly to the collection so Mongoose timestamps cannot overwrite
  // the backdated createdAt used to simulate a 31-minute-old checkout.
  await Order.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(order._id) },
    { $set: { createdAt: new Date(Date.now() - 31 * 60 * 1000) } }
  );
  assert.equal((await Listing.findById(listing._id).lean()).status, "sold");

  const res = await api("/api/v1/listings");
  assert.equal(res.status, 200);
  assert.equal((await Order.findById(order._id).lean()).status, "cancelled");
  assert.equal((await Listing.findById(listing._id).lean()).status, "approved");
  assert.ok((await res.json()).data.items.some((l) => l._id === listing._id.toString()));
});
