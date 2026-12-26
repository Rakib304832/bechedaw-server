import { Payment } from "../payments/payment.model";

export const adminTransactionService = {
  async listTransactions() {
    return Payment.find()
      .populate("orderId", "amount status paymentStatus buyerId sellerId")
      .sort({ createdAt: -1 })
      .lean();
  },
};
