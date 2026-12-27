import { Request, Response } from "express";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";
import { sendSuccess } from "../../utils/apiResponse";
import { Category } from "../categories/category.model";
import { Listing } from "../listings/listing.model";

// Gemini 1.5 models were retired; use a current stable model with a fallback
// so a regional rollout difference does not break the assistant.
const GEMINI_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-flash-latest",
];

const getModel = () => {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(
      "AI assistant is not configured. Set GEMINI_API_KEY in the environment.",
      503
    );
  }
  const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  return (model: string) => genAI.getGenerativeModel({ model });
};

export const askAssistant = async (req: Request, res: Response) => {
  const { question } = req.body as { question: string };

  // Lightweight marketplace context (no secrets, no private user data).
  const [categories, listings] = await Promise.all([
    Category.find({ isActive: true }).select("name").limit(30).lean(),
    Listing.find({ status: "approved", isDeleted: { $ne: true } })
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

  const getGenerativeModel = getModel();
  let answer = "";
  let lastError: unknown;
  for (const modelName of GEMINI_MODELS) {
    try {
      const result = await getGenerativeModel(modelName).generateContent(prompt);
      answer = result.response.text();
      if (answer) break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!answer) {
    const detail = lastError instanceof Error ? lastError.message : "Unknown AI provider error";
    throw new AppError(`AI assistant could not generate a response: ${detail}`, 502);
  }

  return sendSuccess(res, { answer, contextUsed: { categories: context.categories.length, listings: context.sampleListings.length } }, "AI response generated");
};
