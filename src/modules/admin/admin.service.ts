import { Listing } from "../listings/listing.model";
import { Order } from "../orders/order.model";
import { Payment } from "../payments/payment.model";
import { User } from "../users/user.model";

export const adminDashboardService = {
  async getDashboardStats() {
    const [
      totalUsers,
      totalSellers,
      totalListings,
      totalOrders,
      activeListings,
      pendingListings,
      soldListings,
      revenueAgg,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "seller" }),
      Listing.countDocuments(),
      Order.countDocuments(),
      Listing.countDocuments({ status: "approved", isDeleted: false }),
      Listing.countDocuments({ status: "pending", isDeleted: false }),
      Listing.countDocuments({ status: "sold" }),
      Payment.aggregate([
        { $match: { status: "paid" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
    ]);

    return {
      totalUsers,
      totalSellers,
      totalListings,
      activeListings,
      pendingListings,
      soldListings,
      totalOrders,
      totalRevenue: revenueAgg[0]?.total || 0,
    };
  },
};
