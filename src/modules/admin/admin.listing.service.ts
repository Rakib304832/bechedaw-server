import { AppError } from "../../utils/appError";
import { Listing } from "../listings/listing.model";

export const adminListingService = {
  async listListings() {
    return Listing.find()
      .populate("categoryId", "name")
      .populate("sellerId", "name email")
      .sort({ createdAt: -1 })
      .lean();
  },

  async approveListing(listingId: string) {
    const listing = await Listing.findById(listingId);
    if (!listing) throw new AppError("Listing not found", 404);
    listing.status = "approved";
    await listing.save();
    return listing.toObject();
  },

  async rejectListing(listingId: string) {
    const listing = await Listing.findById(listingId);
    if (!listing) throw new AppError("Listing not found", 404);
    listing.status = "rejected";
    await listing.save();
    return listing.toObject();
  },

  async featureListing(listingId: string) {
    const listing = await Listing.findById(listingId);
    if (!listing) throw new AppError("Listing not found", 404);
    listing.isFeatured = true;
    await listing.save();
    return listing.toObject();
  },

  async unfeatureListing(listingId: string) {
    const listing = await Listing.findById(listingId);
    if (!listing) throw new AppError("Listing not found", 404);
    listing.isFeatured = false;
    await listing.save();
    return listing.toObject();
  },
};
