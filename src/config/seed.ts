import mongoose from "mongoose";
import { env } from "./env";
import { User } from "../modules/users/user.model";
import { dynamicImport } from "../utils/dynamicImport";

const ensureCredentialPassword = async (
  userId: mongoose.Types.ObjectId,
  password: string
) => {
  const { hashPassword } = await dynamicImport<any>("better-auth/crypto");
  const hashedPassword = await hashPassword(password);
  const db = mongoose.connection.db!;
  const accounts = db.collection("accounts");
  const existing = await accounts.findOne({
    userId,
    providerId: "credential",
  });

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

/**
 * Idempotent demo admin bootstrap.
 * Creates/updates a BetterAuth-compatible credential user in `users` + `accounts`.
 */
export const seedDemoAdmin = async (): Promise<void> => {
  const email = env.DEMO_ADMIN_EMAIL.toLowerCase();
  const existing = await User.findOne({ email });

  if (existing) {
    let changed = false;
    if (existing.role !== "admin") { existing.role = "admin"; changed = true; }
    if (existing.sellerStatus !== "approved") { existing.sellerStatus = "approved"; changed = true; }
    if (existing.isBanned) { existing.isBanned = false; changed = true; }
    if (changed) await existing.save();
    await ensureCredentialPassword(existing._id as mongoose.Types.ObjectId, env.DEMO_ADMIN_PASSWORD);
    return;
  }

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
  await ensureCredentialPassword(userId, env.DEMO_ADMIN_PASSWORD);

  console.log(`[seed] Demo admin ready: ${email}`);
};
