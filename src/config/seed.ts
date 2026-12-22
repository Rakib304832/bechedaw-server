import { hashPassword } from "better-auth/crypto";
import mongoose from "mongoose";
import { env } from "./env";
import { User } from "../modules/users/user.model";

/**
 * Idempotent demo admin bootstrap.
 * Creates a BetterAuth-compatible credential user in `users` + `accounts`.
 */
export const seedDemoAdmin = async (): Promise<void> => {
  const email = env.DEMO_ADMIN_EMAIL.toLowerCase();
  const existing = await User.findOne({ email });

  if (existing) {
    if (existing.role !== "admin" || existing.sellerStatus !== "approved") {
      existing.role = "admin";
      existing.sellerStatus = "approved";
      existing.isBanned = false;
      await existing.save();
    }
    return;
  }

  const hashedPassword = await hashPassword(env.DEMO_ADMIN_PASSWORD);
  const userId = new mongoose.Types.ObjectId();

  await User.create({
    _id: userId,
    name: "Bechedaw Admin",
    email,
    emailVerified: true,
    role: "admin",
    sellerStatus: "approved",
    isBanned: false,
    wishlist: [],
  });

  await mongoose.connection.db!.collection("accounts").insertOne({
    _id: new mongoose.Types.ObjectId(),
    userId,
    providerId: "credential",
    accountId: userId.toString(),
    password: hashedPassword,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  console.log(`[seed] Demo admin ready: ${email}`);
};
