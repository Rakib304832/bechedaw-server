const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  setupTestApp,
  makeUser,
  makeCategory,
  loginAs,
  models: { User, SellerApplication },
} = require("./helpers");
const { backfillPendingSellerApplications } = require("../dist/modules/sellerApplications/sellerApp.service");

let base;
let cleanup;

const setup = async () => {
  if (!base) ({ base, cleanup } = await setupTestApp());
  return base;
};

test.after(async () => {
  if (cleanup) await cleanup();
});

const post = (path, body, token) =>
  fetch(base + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

test("intent=sell creates pending application, admin approval enables listing creation", async () => {
  await setup();
  const admin = await makeUser({ role: "admin" });
  const adminToken = await loginAs(base, admin);

  const reg = await post("/api/v1/auth/register", {
    name: "New Seller",
    email: "newseller@example.com",
    password: "Pass123",
    intent: "sell",
  });
  assert.equal(reg.status, 201);
  const { user, token } = (await reg.json()).data;
  assert.equal(user.role, "seller");
  assert.equal(user.sellerStatus, "pending");

  const app = await SellerApplication.findOne({ userId: user._id }).lean();
  assert.ok(app);
  assert.equal(app.status, "pending");
  assert.equal(app.businessName, "New Seller");
  assert.equal(app.businessDescription, "Registered as a seller.");
  assert.equal(app.nidOrDocument, "Not provided");

  const list = await fetch(base + "/api/v1/seller-applications?status=pending", {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(list.status, 200);
  assert.ok((await list.json()).data.items.some((a) => a._id === app._id.toString()));

  const approve = await fetch(base + `/api/v1/seller-applications/${app._id}/approve`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(approve.status, 200);
  assert.equal((await User.findById(user._id).lean()).sellerStatus, "approved");

  const category = await makeCategory();
  const listing = await post("/api/v1/listings", {
    title: "Approved seller listing",
    description: "A valid description with enough characters.",
    price: 4200,
    categoryId: category._id.toString(),
    condition: "used",
    location: "Dhaka",
    images: ["https://example.com/phone.jpg"],
  }, token);
  assert.equal(listing.status, 201);
});

test("POST /seller-applications keeps role=user until approval", async () => {
  await setup();
  const admin = await makeUser({ role: "admin" });
  const adminToken = await loginAs(base, admin);
  const applicant = await makeUser({ role: "user", sellerStatus: "none" });
  const token = await loginAs(base, applicant);

  const res = await post("/api/v1/seller-applications", {
    businessName: "Rakib Store",
    businessDescription: "Selling gently used electronics and books in Dhaka.",
    nidOrDocument: "NID-1234567890",
  }, token);
  assert.equal(res.status, 201);
  const app = (await res.json()).data;
  const userAfter = await User.findById(applicant._id).lean();
  assert.equal(userAfter.role, "user");
  assert.equal(userAfter.sellerStatus, "pending");

  const approve = await fetch(base + `/api/v1/seller-applications/${app._id}/approve`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(approve.status, 200);
  assert.equal((await User.findById(applicant._id).lean()).role, "seller");
});

test("startup backfill is idempotent for pending sellers without applications", async () => {
  await setup();
  const legacy = await makeUser({
    role: "seller",
    sellerStatus: "pending",
    name: "Legacy Seller",
  });
  assert.equal(await backfillPendingSellerApplications(), 1);
  assert.equal(await backfillPendingSellerApplications(), 0);
  const app = await SellerApplication.findOne({ userId: legacy._id }).lean();
  assert.equal(app.status, "pending");
  assert.equal(app.businessName, "Legacy Seller");
  assert.equal(app.nidOrDocument, "Not provided");
});
