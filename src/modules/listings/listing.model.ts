import { Document, Schema, Types, model } from "mongoose";

export type ListingCondition = "new" | "like-new" | "used" | "refurbished";
export type ListingStatus = "pending" | "approved" | "rejected" | "sold" | "active";

export interface IListing extends Document {
  title: string;
  description: string;
  images: string[];
  price: number;
  categoryId: Types.ObjectId;
  condition: ListingCondition;
  location: string;
  sellerId: Types.ObjectId;
  status: ListingStatus;
  isFeatured: boolean;
  isDeleted: boolean;
  views: number;
  createdAt: Date;
  updatedAt: Date;
}

const listingSchema = new Schema<IListing>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true },
    images: [{ type: String }],
    price: { type: Number, required: true, min: 0 },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
      index: true,
    },
    condition: {
      type: String,
      enum: ["new", "like-new", "used", "refurbished"] as ListingCondition[],
      required: true,
      index: true,
    },
    location: { type: String, required: true, trim: true, index: true },
    sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "sold", "active"] as ListingStatus[],
      default: "pending",
      index: true,
    },
    isFeatured: { type: Boolean, default: false },
    // Soft delete keeps the document so historical orders/reviews stay intact.
    isDeleted: { type: Boolean, default: false, index: true },
    views: { type: Number, default: 0 },
  },
  { collection: "listings", timestamps: true }
);

// Compound indexes serving browse/filter/sort and admin moderation queues.
listingSchema.index({ status: 1, createdAt: -1 });
listingSchema.index({ status: 1, price: 1 });
listingSchema.index({ status: 1, views: -1 });
listingSchema.index({ categoryId: 1, status: 1 });
listingSchema.index({ sellerId: 1, status: 1 });
listingSchema.index({ isFeatured: 1, status: 1 });

export const Listing = model<IListing>("Listing", listingSchema);
