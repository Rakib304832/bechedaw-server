import { Document, Schema, Types, model } from "mongoose";

export type UserRole = "admin" | "user" | "seller";
export type SellerStatus = "none" | "pending" | "approved" | "rejected";

export interface IUser extends Document {
  _id: Types.ObjectId;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  role: UserRole;
  sellerStatus: SellerStatus;
  businessName?: string;
  businessDescription?: string;
  isBanned: boolean;
  wishlist: string[];
  phone?: string;
  shippingAddress?: string;
  avatar?: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Aligned with BetterAuth's `users` collection (mongodbAdapter usePlural: true).
 * BetterAuth stores `_id` as ObjectId and maps it to `id` in API responses.
 */
const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    image: { type: String, default: null },

    role: {
      type: String,
      enum: ["admin", "user", "seller"] as UserRole[],
      default: "user",
      index: true,
    },
    sellerStatus: {
      type: String,
      enum: ["none", "pending", "approved", "rejected"] as SellerStatus[],
      default: "none",
      index: true,
    },
    businessName: { type: String, trim: true },
    businessDescription: { type: String, trim: true },
    isBanned: { type: Boolean, default: false },
    wishlist: [{ type: String }],
    phone: { type: String, trim: true },
    shippingAddress: { type: String, trim: true },
    avatar: { type: String },
  },
  {
    collection: "users",
    timestamps: true,
  }
);

export const User = model<IUser>("User", userSchema);
