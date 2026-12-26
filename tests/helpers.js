// Shared test setup: every test file runs against its own database on the
// configured MongoDB cluster so real API flows never touch development data.
const path = require("node:path");
require("dotenv").config();

const fileTag = path
  .basename(process.argv[1] || "test")
  .replace(/\.test\.js$/, "")
  .replace(/[^a-z0-9_]/gi, "_")
  .toLowerCase();

const url = new URL(process.env.DATABASE_URL);
url.pathname = `/bechedaw_test_${fileTag}`;
process.env.DATABASE_URL = url.toString();
process.env.CLIENT_URL = "http://localhost:3000";
process.env.BETTER_AUTH_URL = "http://localhost:5000";
process.env.SSLCOMMERZ_MODE = "sandbox";
process.env.SSLCOMMERZ_STORE_ID = "test_store_id";
process.env.SSLCOMMERZ_STORE_PASS = "test_store_pass";
process.env.GEMINI_API_KEY = "";

const { connectDB, disconnectDB } = require("../dist/config/db");
const { createApp } = require("../dist/app");
const { User } = require("../dist/modules/users/user.model");
const { Category } = require("../dist/modules/categories/category.model");
const { Listing } = require("../dist/modules/listings/listing.model");
const { Order } = require("../dist/modules/orders/order.model");
const { Payment } = require("../dist/modules/payments/payment.model");
const { Review } = require("../dist/modules/reviews/review.model");
const { Notification } = require("../dist/modules/notifications/notification.model");
const { SellerApplication } = require("../dist/modules/sellerApplications/sellerApp.model");
const { hashPassword } = require("better-auth/crypto");

// Atlas DB users may have readWrite but not dropDatabase; clearing known
// collections gives every test a clean slate without elevated privileges.
const clearTestCollections = async () => {
  const collections = await mongoose.connection.db.listCollections().toArray();
  await Promise.all(
    collections.map((c) => mongoose.connection.db.collection(c.name).deleteMany({}))
  );
};

const setupTestApp = async () => {
  await connectDB();
  await clearTestCollections();
  const server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const cleanup = async () => {
    await new Promise((resolve) => server.close(resolve));
    await clearTestCollections();
    await disconnectDB();
  };
  return { base, server, cleanup };
};

const mongoose = require("mongoose");

const makeUser = (overrides = {}) =>
  User.create({
    name: "Test User",
    email: `user_${Math.random().toString(36).slice(2)}@example.com`,
    role: "user",
    sellerStatus: "none",
    isBanned: false,
    wishlist: [],
    ...overrides,
  });

const makeCategory = (overrides = {}) =>
  Category.create({
    name: `Category ${Math.random().toString(36).slice(2, 8)}`,
    description: "Test category",
    isActive: true,
    ...overrides,
  });

const makeListing = async (sellerId, categoryId, overrides = {}) =>
  Listing.create({
    title: "Test Listing Item",
    description: "A realistic test listing description.",
    images: ["https://example.com/item.jpg"],
    price: 5000,
    categoryId,
    condition: "used",
    location: "Dhaka",
    sellerId,
    status: "approved",
    isFeatured: false,
    ...overrides,
  });

// Creates a real BetterAuth credential account so /auth/login issues a JWT.
const loginAs = async (base, user, password = "Pass123") => {
  await mongoose.connection.db.collection("accounts").insertOne({
    userId: user._id,
    providerId: "credential",
    accountId: user._id.toString(),
    password: await hashPassword(password),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const res = await fetch(base + "/api/v1/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password }),
  });
  if (!res.ok) throw new Error(`login failed: ${res.status} ${await res.text()}`);
  return (await res.json()).data.token;
};

const shippingAddress = {
  fullName: "Test Buyer",
  phone: "01711111111",
  addressLine: "12 Test Road, Dhanmondi",
  city: "Dhaka",
  country: "Bangladesh",
};

module.exports = {
  setupTestApp,
  makeUser,
  makeCategory,
  makeListing,
  loginAs,
  shippingAddress,
  models: { User, Category, Listing, Order, Payment, Review, Notification, SellerApplication },
  mongoose,
};
