import { Document, Schema, Types, model } from "mongoose";

export type SellerApplicationStatus = "pending" | "approved" | "rejected";

export interface ISellerApplication extends Document {
  userId: Types.ObjectId;
  businessName: string;
  businessDescription: string;
  nidOrDocument: string;
  status: SellerApplicationStatus;
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const sellerApplicationSchema = new Schema<ISellerApplication>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    businessName: { type: String, required: true, trim: true },
    businessDescription: { type: String, required: true, trim: true },
    nidOrDocument: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"] as SellerApplicationStatus[],
      default: "pending",
      index: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

sellerApplicationSchema.index({ userId: 1, status: 1 });
sellerApplicationSchema.index({ status: 1, createdAt: -1 });

export const SellerApplication = model<ISellerApplication>(
  "SellerApplication",
  sellerApplicationSchema
);
