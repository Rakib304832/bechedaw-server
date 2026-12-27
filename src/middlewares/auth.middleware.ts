import { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/appError";
import { User, IUser, UserRole } from "../modules/users/user.model";
import { verifyBearerToken } from "../modules/auth/auth.service";

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
    }
  }
}

/**
 * Optional bearer auth for public routes that still need to know the viewer
 * (e.g. listing details where the owner, admin or an order buyer may see
 * non-approved items). Invalid/missing tokens simply leave req.user undefined.
 */
export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return next();
    const token = header.slice(7).trim();
    if (!token) return next();

    const payload = await verifyBearerToken(token);
    if (!payload?.sub) return next();
    const user = await User.findById(payload.sub).lean();
    if (user && !user.isBanned) {
      req.user = user as unknown as IUser;
    }
    next();
  } catch (error) {
    next(error);
  }
};

export const requireAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return next(new AppError("Authentication required", 401));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new AppError("Authentication required", 401));
    }

    const payload = await verifyBearerToken(token);
    if (!payload?.sub) {
      return next(new AppError("Invalid or expired token", 401));
    }

    // `.lean()` returns a plain object so `req.user` serializes as clean JSON
    // (no Mongoose internals such as `$__`, `$isNew`, `_doc`).
    const user = await User.findById(payload.sub).lean();
    if (!user) {
      return next(new AppError("Account not found", 401));
    }
    if (user.isBanned) {
      return next(new AppError("Account is banned", 403));
    }

    req.user = user as unknown as IUser;
    next();
  } catch (error) {
    next(error);
  }
};

export const requireRole = (...roles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new AppError("Authentication required", 401));
    if (!roles.includes(req.user.role)) {
      return next(new AppError("Insufficient permissions", 403));
    }
    next();
  };
};

export const requireApprovedSeller = (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  if (!req.user) return next(new AppError("Authentication required", 401));
  if (req.user.role !== "seller" || req.user.sellerStatus !== "approved") {
    return next(
      new AppError("Seller approval is required for this action", 403)
    );
  }
  next();
};
