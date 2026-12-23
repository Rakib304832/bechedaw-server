import { Request, Response } from "express";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import { sendSuccess } from "../../utils/apiResponse";
import { Category } from "../categories/category.model";
import { Listing } from "../listings/listing.model";

const getModel = () => {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(
      "AI assistant is not configured. Set GEMINI_API_KEY in the environment.",
      503
    );
  }
  const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  return genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
};

export const askAssistant = async (req: Request, res: Response) => {
  const { question } = req.body as { question: string };

  // Lightweight marketplace context (no secrets, no private user data).
  const [categories, listings] = await Promise.all([
    Category.find({ isActive: true }).select("name").limit(30).lean(),
    Listing.find({ status: { $in: ["approved", "active"] } })
      .select("title price condition location categoryId")
      .populate("categoryId", "name")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);

  const context = {
    categories: categories.map((c: any) => c.name),
    sampleListings: listings.map((l: any) => ({
      title: l.title,
      price: l.price,
      condition: l.condition,
      location: l.location,
      category: l.categoryId?.name ?? null,
    })),
  };

  const prompt = [
    "You are Bechedaw Assistant, a helpful marketplace guide for Bechedaw.com (Bangladesh).",
    "Answer the user's question using the marketplace context when relevant.",
    "Be concise, practical, and honest. Do not invent listings that are not in context.",
    "If the answer depends on live data not provided, say so clearly.",
    "",
    "Marketplace context (JSON):",
    JSON.stringify(context),
    "",
    `User question: ${question}`,
  ].join("\n");

  const model = getModel();
  const result = await model.generateContent(prompt);
  const answer = result.response.text();

  return sendSuccess(res, { answer, contextUsed: { categories: context.categories.length, listings: context.sampleListings.length } }, "AI response generated");
};
