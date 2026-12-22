import { Document, Schema, Types, model } from "mongoose";

export interface ISession extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  token: string;
  expiresAt: Date;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Aligned with BetterAuth's `sessions` collection (mongodbAdapter usePlural: true).
 */
const sessionSchema = new Schema<ISession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    token: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: true },
    ipAddress: { type: String, default: null },
    userAgent: { type: String, default: null },
  },
  { collection: "sessions", timestamps: true }
);

sessionSchema.index({ userId: 1, expiresAt: 1 });

export const Session = model<ISession>("Session", sessionSchema);
