import mongoose from "mongoose";
import { env } from "./env";

export const connectDB = async (): Promise<typeof mongoose> => {
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing");
  }

  try {
    mongoose.set("strictQuery", true);
    // Fail fast instead of buffering forever when DB is unavailable.
    mongoose.set("bufferTimeoutMS", 10000);
    const connection = await mongoose.connect(env.DATABASE_URL, {
      autoIndex: env.NODE_ENV !== "production",
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });

    console.log(`[db] MongoDB connected: ${connection.connection.host}`);
    return connection;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown DB error";
    console.error(`[db] MongoDB connection failed: ${message}`);
    throw error;
  }
};

export const disconnectDB = async (): Promise<void> => {
  await mongoose.disconnect();
};
