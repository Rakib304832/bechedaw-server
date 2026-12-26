const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  setupTestApp,
  makeUser,
  makeCategory,
  makeListing,
  loginAs,
  shippingAddress,
  models: { Order },
} = require("./helpers");

let base;
let cleanup;

const setup = async () => {
  if (!base) ({ base, cleanup } = await setupTestApp());
  return base;
};

test.after(async () => {
  if (cleanup) await cleanup();
});

test("GET /listings/:id optional auth enforces visibility rules", async () => {
  await setup();
  const owner = await makeUser({ role: "seller", sellerStatus: "approved" });
  const stranger = await makeUser();
  const admin = await makeUser({ role: "admin" });
  const category = await makeCategory();
  const listing = await makeListing(owner._id, category._id, { status: "pending" });

  const ownerToken = await loginAs(base, owner);
  const strangerToken = await loginAs(base, stranger);
  const adminToken = await loginAs(base, admin);

  const get = (id, token) =>
    fetch(`${base}/api/v1/listings/${id}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

  assert.equal((await get(listing._id)).status, 404);
  assert.equal((await get(listing._id, strangerToken)).status, 404);
  assert.equal((await get(listing._id, ownerToken)).status, 200);
  assert.equal((await get(listing._id, adminToken)).status, 200);

  // After an order, the buyer can view the listing even when sold/pending.
  await Order.create({
    buyerId: stranger._id,
    sellerId: owner._id,
    listingId: listing._id,
    amount: listing.price,
    status: "pending",
    paymentStatus: "unpaid",
    shippingAddress,
  });
  const asBuyer = await get(listing._id, strangerToken);
  assert.equal(asBuyer.status, 200);
  assert.equal((await asBuyer.json()).data._id, listing._id.toString());
});
