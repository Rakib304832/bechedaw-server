import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import { loginUser, registerUser } from "./auth.service";
import { LoginBody, RegisterBody } from "./auth.validator";

const sanitizeUser = (user: Record<string, unknown> | null) => {
  if (!user) return null;
  const { password, __v, ...safe } = user;
  void password;
  void __v;
  return safe;
};

const applyAuthCookies = (res: Response, cookie: string | null, token: string | null) => {
  if (cookie) res.setHeader("Set-Cookie", cookie);
  if (token) res.setHeader("set-auth-jwt", token);
};

export const register = async (req: Request, res: Response) => {
  const { user, token, cookie } = await registerUser(req.body as RegisterBody);
  applyAuthCookies(res, cookie, token);

  return sendSuccess(
    res,
    { user: sanitizeUser(user as unknown as Record<string, unknown>), token },
    "Registration successful",
    201
  );
};

export const login = async (req: Request, res: Response) => {
  const { user, token, cookie } = await loginUser(req.body as LoginBody);
  applyAuthCookies(res, cookie, token);

  return sendSuccess(
    res,
    { user: sanitizeUser(user as unknown as Record<string, unknown>), token },
    "Login successful"
  );
};

export const me = async (req: Request, res: Response) => {
  return sendSuccess(
    res,
    { user: sanitizeUser(req.user as unknown as Record<string, unknown>) },
    "Authenticated user"
  );
};
