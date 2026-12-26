import { Types } from "mongoose";
import { AppError } from "../../utils/appError";
import {
  buildPaginationMeta,
  parsePagination,
} from "../../utils/pagination";
import { sendNotification } from "../notifications/notification.service";
import { User } from "../users/user.model";
import { SellerApplication } from "./sellerApp.model";
import {
  SellerAppCreateBody,
  SellerAppQuery,
} from "./sellerApp.validator";

/**
 * Startup backfill: legacy pending sellers created before applications existed
 * get a single pending application with contract defaults. Idempotent because
 * an existing application for the user is never duplicated.
 */
export const backfillPendingSellerApplications = async () => {
  const pendingSellers = await User.find({
    role: "seller",
    sellerStatus: "pending",
  })
    .select("_id name businessName")
    .lean();
  let created = 0;
  for (const seller of pendingSellers) {
    const existing = await SellerApplication.exists({ userId: seller._id });
    if (existing) continue;
    await SellerApplication.create({
      userId: seller._id,
      businessName: seller.businessName?.trim() || seller.name,
      businessDescription: "Registered as a seller.",
      nidOrDocument: "Not provided",
      status: "pending",
    });
    created += 1;
  }
  return created;
};

export const submitApplication = async (
  userId: string,
  body: SellerAppCreateBody
) => {
  const user = await User.findById(userId);
  if (!user) throw new AppError("Account not found", 404);
  if (user.isBanned) throw new AppError("Account is banned", 403);
  if (user.sellerStatus === "approved") {
    throw new AppError("You are already an approved seller", 409);
  }

  // One live application per user: replace a rejected/pending one on resubmit.
  const existing = await SellerApplication.findOne({
    userId: new Types.ObjectId(userId),
    status: { $in: ["pending", "approved"] },
  });

  if (existing?.status === "approved") {
    throw new AppError("You are already an approved seller", 409);
  }

  if (existing) {
    // Resubmission of a pending application updates it in place.
    existing.set({ ...body, status: "pending" });
    await existing.save();

    // Keep user profile fields in sync; applicants keep role=user until
    // approval, while registered pending sellers keep role=seller.
    user.businessName = body.businessName;
    user.businessDescription = body.businessDescription;
    user.sellerStatus = "pending";
    await user.save();

    return existing;
  }

  const application = await SellerApplication.create({
    userId: new Types.ObjectId(userId),
    ...body,
  });

  user.businessName = body.businessName;
  user.businessDescription = body.businessDescription;
  user.sellerStatus = "pending";
  await user.save();

  return application;
};

export const getMyApplication = async (userId: string) => {
  return SellerApplication.findOne({
    userId: new Types.ObjectId(userId),
  })
    .sort({ createdAt: -1 })
    .lean();
};

export const listApplications = async (query: SellerAppQuery) => {
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;

  const paginationOptions = parsePagination(query.page, query.limit);
  const [items, total] = await Promise.all([
    SellerApplication.find(filter)
      .sort({ createdAt: -1 })
      .skip(paginationOptions.skip)
      .limit(paginationOptions.limit)
      .populate("userId", "name email businessName")
      .lean(),
    SellerApplication.countDocuments(filter),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, paginationOptions),
  };
};

const decideApplication = async (
  applicationId: string,
  decision: "approved" | "rejected",
  reviewerId?: string
) => {
  const application = await SellerApplication.findById(applicationId);
  if (!application) throw new AppError("Application not found", 404);
  if (application.status !== "pending") {
    throw new AppError(
      `Application already ${application.status}`,
      409
    );
  }

  application.status = decision;
  if (reviewerId) {
    application.reviewedBy = new Types.ObjectId(reviewerId);
    application.reviewedAt = new Date();
  }
  await application.save();

  const user = await User.findById(application.userId);
  if (user && !user.isBanned) {
    // Approved sellers keep the seller role; rejected applicants stay buyers
    // (the brief requires role = user after a rejection).
    user.role = decision === "approved" ? "seller" : "user";
    user.sellerStatus = decision;
    await user.save();
  }

  void sendNotification({
    userId: application.userId.toString(),
    type: "seller_application",
    title: decision === "approved" ? "Seller application approved" : "Seller application rejected",
    body:
      decision === "approved"
        ? "Your seller account is approved. You can now publish listings."
        : "Your seller application was rejected. You may resubmit with updated details.",
    entityId: application._id,
  }).catch(() => undefined);

  return application;
};

export const approveApplication = (applicationId: string, reviewerId?: string) =>
  decideApplication(applicationId, "approved", reviewerId);

export const rejectApplication = (applicationId: string, reviewerId?: string) =>
  decideApplication(applicationId, "rejected", reviewerId);
