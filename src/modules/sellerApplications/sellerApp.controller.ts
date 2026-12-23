import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import {
  approveApplication,
  getMyApplication,
  listApplications,
  rejectApplication,
  submitApplication,
} from "./sellerApp.service";
import {
  SellerAppCreateBody,
  SellerAppQuery,
} from "./sellerApp.validator";

export const submit = async (req: Request, res: Response) => {
  const userId = req.user!._id.toString();
  const application = await submitApplication(userId, req.body as SellerAppCreateBody);
  return sendSuccess(
    res,
    application,
    "Application submitted and pending admin review",
    201
  );
};

export const mine = async (req: Request, res: Response) => {
  const userId = req.user!._id.toString();
  const application = await getMyApplication(userId);
  if (!application) {
    return sendSuccess(res, null, "No seller application found");
  }
  return sendSuccess(res, application, "Application retrieved");
};

export const list = async (req: Request, res: Response) => {
  const result = await listApplications(req.query as unknown as SellerAppQuery);
  return sendSuccess(res, result, "Applications retrieved");
};

export const approve = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const application = await approveApplication(id, req.user!._id.toString());
  return sendSuccess(res, application, "Application approved");
};

export const reject = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const application = await rejectApplication(id, req.user!._id.toString());
  return sendSuccess(res, application, "Application rejected");
};
