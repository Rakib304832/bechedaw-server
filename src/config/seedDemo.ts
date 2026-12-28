import "dotenv/config";
import mongoose from "mongoose";
import { Category } from "../modules/categories/category.model";
import { Listing } from "../modules/listings/listing.model";
import { SellerApplication } from "../modules/sellerApplications/sellerApp.model";
import { User } from "../modules/users/user.model";
import { connectDB, disconnectDB } from "./db";
import { env } from "./env";
import { seedDemoAdmin } from "./seed";
import { dynamicImport } from "../utils/dynamicImport";

const ensureCredentialPassword = async (
  userId: mongoose.Types.ObjectId,
  password: string
) => {
  const { hashPassword } = await dynamicImport<any>("better-auth/crypto");
  const hashedPassword = await hashPassword(password);
  const db = mongoose.connection.db!;
  const accounts = db.collection("accounts");
  const existing = await accounts.findOne({ userId, providerId: "credential" });
  if (existing) {
    await accounts.updateOne(
      { _id: existing._id },
      {
        $set: {
          password: hashedPassword,
          accountId: existing.accountId ?? userId.toString(),
          updatedAt: new Date(),
        },
      }
    );
    return;
  }
  await accounts.insertOne({
    _id: new mongoose.Types.ObjectId(),
    userId,
    providerId: "credential",
    accountId: userId.toString(),
    password: hashedPassword,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
};

const upsertDemoUser = async (input: {
  email: string;
  name: string;
  password: string;
  role: "user" | "seller";
  sellerStatus: "none" | "approved";
  businessName?: string;
  businessDescription?: string;
}) => {
  const email = input.email.toLowerCase();
  let user = await User.findOne({ email });
  if (!user) {
    const userId = new mongoose.Types.ObjectId();
    user = await User.create({
      _id: userId,
      name: input.name,
      email,
      emailVerified: true,
      role: input.role,
      sellerStatus: input.sellerStatus,
      businessName: input.businessName,
      businessDescription: input.businessDescription,
      isBanned: false,
      wishlist: [],
    });
    await ensureCredentialPassword(userId, input.password);
    return user;
  }

  let changed = false;
  if (user.role !== input.role) { user.role = input.role; changed = true; }
  if (user.sellerStatus !== input.sellerStatus) { user.sellerStatus = input.sellerStatus; changed = true; }
  if (input.businessName && user.businessName !== input.businessName) {
    user.businessName = input.businessName;
    changed = true;
  }
  if (changed) await user.save();
  // Always refresh the demo password so existing demo accounts match the brief.
  await ensureCredentialPassword(user._id as mongoose.Types.ObjectId, input.password);
  return user;
};

const CATEGORIES = [
  { name: "Electronics", description: "Gadgets and electronics" },
  { name: "Phones & Tablets", description: "Mobile devices and accessories" },
  { name: "Furniture", description: "Home and office furniture" },
  { name: "Books", description: "New and used books" },
  { name: "Fashion", description: "Clothing and accessories" },
  { name: "Home & Garden", description: "Household and garden items" },
];

const LISTINGS: Array<{
  title: string;
  description: string;
  price: number;
  category: string;
  condition: "new" | "like-new" | "used" | "refurbished";
  location: string;
  isFeatured: boolean;
}> = [
  {
    title: "MacBook Air M2 13-inch",
    description: "Excellent condition MacBook Air M2 with 8GB RAM and 256GB SSD. Includes original charger and box.",
    price: 95000,
    category: "Electronics",
    condition: "like-new",
    location: "Dhaka",
    isFeatured: true,
  },
  {
    title: "Samsung Galaxy S23 Ultra",
    description: "Factory unlocked Samsung Galaxy S23 Ultra, 256GB, in great shape with full battery health.",
    price: 88000,
    category: "Phones & Tablets",
    condition: "used",
    location: "Chattogram",
    isFeatured: false,
  },
  {
    title: "Solid Wood Study Desk",
    description: "Sturdy solid wood study desk with two drawers. Perfect for home office use, minimal wear.",
    price: 8500,
    category: "Furniture",
    condition: "used",
    location: "Dhaka",
    isFeatured: false,
  },
  {
    title: "Complete TypeScript Starter Pack",
    description: "Bundle of three JavaScript and TypeScript books in clean condition, ideal for full-stack developers.",
    price: 1800,
    category: "Books",
    condition: "new",
    location: "Sylhet",
    isFeatured: false,
  },
];

export const seedDemoData = async () => {
  await connectDB();
  await seedDemoAdmin();

  const buyer = await upsertDemoUser({
    email: "buyer@bechedaw.demo",
    name: "Bechedaw Buyer",
    password: env.DEMO_ADMIN_PASSWORD,
    role: "user",
    sellerStatus: "none",
  });

  const seller = await upsertDemoUser({
    email: "seller@bechedaw.demo",
    name: "Bechedaw Seller",
    password: env.DEMO_ADMIN_PASSWORD,
    role: "seller",
    sellerStatus: "approved",
    businessName: "Bechedaw Demo Store",
    businessDescription: "Verified demo marketplace seller.",
  });

  const categoryMap = new Map<string, mongoose.Types.ObjectId>();
  for (const c of CATEGORIES) {
    let doc = await Category.findOne({ name: c.name });
    if (!doc) doc = await Category.create({ ...c, isActive: true });
    categoryMap.set(c.name, doc._id);
  }

  for (const item of LISTINGS) {
    const categoryId = categoryMap.get(item.category)!;
    const title = item.title;
    const exists = await Listing.exists({ title, sellerId: seller._id });
    if (exists) continue;
    await Listing.create({
      title,
      description: item.description,
      images: [],
      price: item.price,
      categoryId,
      condition: item.condition,
      location: item.location,
      sellerId: seller._id,
      status: "approved",
      isFeatured: item.isFeatured,
      views: 0,
    });
  }

  const appExists = await SellerApplication.exists({ userId: seller._id });
  if (!appExists) {
    await SellerApplication.create({
      userId: seller._id,
      businessName: seller.businessName,
      businessDescription: seller.businessDescription,
      nidOrDocument: "demo-approved",
      status: "approved",
    });
  }

  console.log("[seed] Demo data ready");
  console.log(`  Admin:  ${env.DEMO_ADMIN_EMAIL} / ${env.DEMO_ADMIN_PASSWORD}`);
  console.log(`  Seller: ${buyer.email} and ${seller.email} / ${env.DEMO_ADMIN_PASSWORD}`);
  console.log("  Categories: " + CATEGORIES.length + ", Listings: " + LISTINGS.length);
};

if (require.main === module) {
  seedDemoData()
    .catch((err) => {
      console.error("[seed] Failed:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await disconnectDB();
    });
}
