import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import {
  addToWishlist,
  adminGetUserById,
  adminListUsers,
  adminPromoteSeller,
  adminSetBan,
  adminVerifyUser,
  getMyProfile,
  getWishlist,
  removeFromWishlist,
  updateMyProfile,
} from "./user.service";
import { AdminUsersQuery, UpdateProfileBody } from "./user.validator";

export const getMeProfile = async (req: Request, res: Response) => {
  const user = await getMyProfile(req.user!._id.toString());
  return sendSuccess(res, user, "Profile retrieved");
};

export const patchMeProfile = async (req: Request, res: Response) => {
  const user = await updateMyProfile(req.user!._id.toString(), req.body as UpdateProfileBody);
  return sendSuccess(res, user, "Profile updated");
};

export const getMyWishlist = async (req: Request, res: Response) => {
  const items = await getWishlist(req.user!._id.toString());
  return sendSuccess(res, { items }, "Wishlist retrieved");
};

export const postWishlistItem = async (req: Request, res: Response) => {
  const result = await addToWishlist(req.user!._id.toString(), req.body.listingId as string);
  return sendSuccess(res, result, "Added to wishlist");
};

export const deleteWishlistItem = async (req: Request, res: Response) => {
  const result = await removeFromWishlist(req.user!._id.toString(), req.params.listingId as string);
  return sendSuccess(res, result, "Removed from wishlist");
};

export const listUsersAdmin = async (req: Request, res: Response) => {
  const result = await adminListUsers(req.query as unknown as AdminUsersQuery);
  return sendSuccess(res, result, "Users retrieved");
};

export const getUserAdmin = async (req: Request, res: Response) => {
  const user = await adminGetUserById(req.params.id as string);
  return sendSuccess(res, user, "User retrieved");
};

export const verifyUserAdmin = async (req: Request, res: Response) => {
  const user = await adminVerifyUser(req.params.id as string);
  return sendSuccess(res, user, "User verified");
};

export const promoteSellerAdmin = async (req: Request, res: Response) => {
  const user = await adminPromoteSeller(
    req.params.id as string,
    req.user!._id.toString()
  );
  return sendSuccess(res, user, "User promoted to seller");
};

export const banUserAdmin = async (req: Request, res: Response) => {
  const user = await adminSetBan(
    req.params.id as string,
    req.body.isBanned as boolean,
    req.user!._id.toString()
  );
  return sendSuccess(res, user, user.isBanned ? "User banned" : "User unbanned");
};
