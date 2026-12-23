import { Document, Schema, Types, model } from "mongoose";

export type PaymentMethod = "stripe" | "sslcommerz";
export type PaymentRecordStatus = "pending" | "paid" | "failed" | "refunded";

export interface IPayment extends Document {
  orderId: Types.ObjectId;
  transactionId: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentRecordStatus;
  gatewayResponse: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    transactionId: { type: String, required: true, unique: true },
    amount: { type: Number, required: true, min: 0 },
    method: {
      type: String,
      enum: ["stripe", "sslcommerz"] as PaymentMethod[],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"] as PaymentRecordStatus[],
      default: "pending",
      index: true,
    },
    gatewayResponse: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ orderId: 1, status: 1 });
// At most one successful payment per order (DB-level duplicate protection).
paymentSchema.index(
  { orderId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "paid" },
    name: "one_paid_payment_per_order",
  }
);

export const Payment = model<IPayment>("Payment", paymentSchema);
