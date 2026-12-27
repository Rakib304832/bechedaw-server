const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  setupTestApp,
  makeUser,
  makeCategory,
  makeListing,
  loginAs,
  shippingAddress,
  models: { Listing, Order },
  mongoose,
} = require("./helpers");
const { migrateLegacyActiveListings } = require("../dist/modules/listings/listing.service");

let base;
let cleanup;

const setup = async () => {
  if (!base) ({ base, cleanup } = await setupTestApp());
  return base;
};

test.after(async () => {
  if (cleanup) await cleanup();
});

const api = (path, { method = "GET", token, body } = {}) =>
  fetch(base + path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

const validBody = (categoryId) => ({
  title: "Valid Listing Title",
  description: "A valid description longer than ten characters.",
  price: 2500,
  categoryId: categoryId.toString(),
  condition: "used",
  location: "Dhaka",
  images: ["https://example.com/a.jpg"],
});

test("GET /listings/admin/all returns rejected and sold listings with populated refs", async () => {
  await setup();
  const admin = await makeUser({ role: "admin" });
  const seller = await makeUser({ role: "seller", sellerStatus: "approved", businessName: "Demo Store" });
  const category = await makeCategory({ name: "Electronics" });
  const rejected = await makeListing(seller._id, category._id, { status: "rejected" });
  const sold = await makeListing(seller._id, category._id, { status: "sold" });
  const token = await loginAs(base, admin);

  const res = await api("/api/v1/listings/admin/all?status=rejected", { token });
  assert.equal(res.status, 200);
  const body = (await res.json()).data;
  assert.equal(body.pagination.total, 1);
  assert.equal(body.items[0]._id, rejected._id.toString());
  assert.equal(body.items[0].categoryId.name, "Electronics");
  assert.equal(body.items[0].sellerId.name, seller.name);
  assert.equal(body.items[0].sellerId.businessName, "Demo Store");

  const soldRes = await api("/api/v1/listings/admin/all?status=sold", { token });
  assert.equal(soldRes.status, 200);
  assert.equal((await soldRes.json()).data.items[0]._id, sold._id.toString());
});

test("feature takes only {isFeatured}; create/update require 1-10 https images and price > 0", async () => {
  await setup();
  const admin = await makeUser({ role: "admin" });
  const seller = await makeUser({ role: "seller", sellerStatus: "approved" });
  const category = await makeCategory();
  const adminToken = await loginAs(base, admin);
  const sellerToken = await loginAs(base, seller);

  const listing = await makeListing(seller._id, category._id);

  const featureOk = await api(`/api/v1/listings/${listing._id}/feature`, {
    method: "PATCH",
    token: adminToken,
    body: { isFeatured: true },
  });
  assert.equal(featureOk.status, 200);
  assert.equal((await featureOk.json()).data.isFeatured, true);

  const featureBad = await api(`/api/v1/listings/${listing._id}/feature`, {
    method: "PATCH",
    token: adminToken,
    body: { isFeatured: false, status: "approved" },
  });
  assert.equal(featureBad.status, 400);

  const create = (overrides) =>
    api("/api/v1/listings", { method: "POST", token: sellerToken, body: { ...validBody(category._id), ...overrides } });

  assert.equal((await create({ images: [] })).status, 400);
  assert.equal((await create({ images: ["http://example.com/a.jpg"] })).status, 400);
  assert.equal((await create({ images: Array(11).fill("https://example.com/a.jpg") })).status, 400);
  assert.equal((await create({ price: 0 })).status, 400);
  assert.equal((await create({})).status, 201);

  const updateBad = await api(`/api/v1/listings/${listing._id}`, {
    method: "PATCH",
    token: sellerToken,
    body: { images: [], price: -1 },
  });
  assert.equal(updateBad.status, 400);
});

test("update rejects sold or open-order listings with 409", async () => {
  await setup();
  const buyer = await makeUser();
  const seller = await makeUser({ role: "seller", sellerStatus: "approved" });
  const category = await makeCategory();
  const sellerToken = await loginAs(base, seller);

  const sold = await makeListing(seller._id, category._id, { status: "sold" });
  const soldRes = await api(`/api/v1/listings/${sold._id}`, {
    method: "PATCH",
    token: sellerToken,
    body: { title: "Trying to relist" },
  });
  assert.equal(soldRes.status, 409);

  const open = await makeListing(seller._id, category._id);
  await Order.create({
    buyerId: buyer._id,
    sellerId: seller._id,
    listingId: open._id,
    amount: open.price,
    status: "pending",
    paymentStatus: "unpaid",
    shippingAddress,
  });
  const openRes = await api(`/api/v1/listings/${open._id}`, {
    method: "PATCH",
    token: sellerToken,
    body: { title: "Changing during checkout" },
  });
  assert.equal(openRes.status, 409);
});

test("legacy active status migrates to approved and becomes browsable", async () => {
  await setup();
  const seller = await makeUser({ role: "seller", sellerStatus: "approved" });
  const category = await makeCategory();
  const legacy = await makeListing(seller._id, category._id);
  // Raw driver bypasses Mongoose enum validation to simulate legacy DB data.
  await mongoose.connection.db
    .collection("listings")
    .updateOne({ _id: legacy._id }, { $set: { status: "active" } });

  assert.equal(await migrateLegacyActiveListings(), 1);
  assert.equal((await Listing.findById(legacy._id).lean()).status, "approved");
  const browse = await api("/api/v1/listings");
  assert.ok((await browse.json()).data.items.some((l) => l._id === legacy._id.toString()));
});
