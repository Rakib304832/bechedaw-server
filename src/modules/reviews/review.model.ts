import { Document, Schema, model } from "mongoose";

export interface IReview extends Document {
  orderId: Schema.Types.ObjectId;
  reviewerId: Schema.Types.ObjectId;
  sellerId: Schema.Types.ObjectId;
  listingId: Schema.Types.ObjectId;
  rating: number;
  comment?: string;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true,
    },
    reviewerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sellerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    listingId: { type: Schema.Types.ObjectId, ref: "Listing", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

reviewSchema.index({ sellerId: 1, createdAt: -1 });
reviewSchema.index({ listingId: 1, createdAt: -1 });

export const Review = model<IReview>("Review", reviewSchema);
