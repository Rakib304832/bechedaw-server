import { AppError } from "../../utils/appError";
import { SellerApplication } from "../sellerApplications/sellerApp.model";
import { User } from "../users/user.model";

type SellerApplicationPopulatedUser = {
  _id: string;
  name: string;
  email: string;
  role: string;
  sellerStatus: string;
};

export const adminSellerService = {
  async listSellers(status?: "pending" | "approved" | "rejected") {
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;

    const applications = await SellerApplication.find(filter)
      .populate("userId", "name email role sellerStatus")
      .sort({ createdAt: -1 })
      .lean();

    return applications.map((app) => {
      const user = app.userId as unknown as SellerApplicationPopulatedUser | null;
      return {
        id: String(app._id),
        userId: user?._id ? String(user._id) : String(app.userId),
        userName: user?.name ?? null,
        email: user?.email ?? null,
        role: user?.role ?? null,
        sellerStatus: user?.sellerStatus ?? null,
        businessName: app.businessName,
        businessDescription: app.businessDescription,
        nidOrDocument: app.nidOrDocument,
        status: app.status,
        reviewedBy: app.reviewedBy ? String(app.reviewedBy) : null,
        reviewedAt: app.reviewedAt ?? null,
        createdAt: app.createdAt,
      };
    });
  },

  async reviewApplication(
    applicationId: string,
    action: "approve" | "reject",
    reviewedBy: string
  ) {
    const application = await SellerApplication.findById(applicationId);
    if (!application) {
      throw new AppError("Seller application not found", 404);
    }
    if (application.status !== "pending") {
      throw new AppError("Only pending applications can be reviewed", 400);
    }

    application.status = action === "approve" ? "approved" : "rejected";
    application.reviewedBy = reviewedBy as any;
    application.reviewedAt = new Date();
    await application.save();

    // Keep user role/sellerStatus in sync with application decision.
    const user = await User.findById(application.userId);
    if (user) {
      if (action === "approve") {
        user.role = "seller";
        user.sellerStatus = "approved";
        user.businessName = application.businessName;
        user.businessDescription = application.businessDescription;
      } else {
        user.sellerStatus = "rejected";
        // Keep role as seller if they already were, but mark rejected; otherwise leave as user.
        if (user.role !== "seller") user.role = "user";
      }
      await user.save();
    }

    return application.toObject();
  },
};
