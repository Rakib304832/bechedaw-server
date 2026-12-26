import { Request, Response } from "express";
import { sendError, sendSuccess } from "../../utils/apiResponse";
import { adminTransactionService } from "./admin.transaction.service";

export const adminTransactionController = {
  listTransactions: async (_req: Request, res: Response) => {
    try {
      const transactions = await adminTransactionService.listTransactions();
      return sendSuccess(res, transactions, "Transactions retrieved");
    } catch (error) {
      console.error("List transactions failed:", error);
      return sendError(
        res,
        "Failed to retrieve transactions",
        500,
        error instanceof Error ? error.message : "Unknown error"
      );
    }
  },
};
