import { AppError } from "../../utils/appError";
import { IUser, User, UserRole } from "../users/user.model";

export const adminUserService = {
  async listUsers() {
    return User.find().sort({ createdAt: -1 }).lean();
  },

  async searchUsers(query: string) {
    const trimmed = query.trim();
    const filter: any = {};
    if (trimmed) {
      const regex = new RegExp(trimmed, "i");
      filter.$or = [{ name: regex }, { email: regex }];
    }
    return User.find(filter).sort({ createdAt: -1 }).lean();
  },

  async banUser(userId: string, isBanned: boolean) {
    const user = await User.findByIdAndUpdate(
      userId,
      { $set: { isBanned } },
      { new: true }
    ).lean();
    if (!user) throw new AppError("User not found", 404);
    return user;
  },

  async promoteToSeller(userId: string) {
    const user = await User.findById(userId);
    if (!user) throw new AppError("User not found", 404);

    user.role = "seller" as UserRole;
    if (user.sellerStatus === "none") {
      user.sellerStatus = "approved";
    }
    await user.save();
    return user.toObject();
  },
};
