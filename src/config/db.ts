import mongoose from "mongoose";
import { env } from "./env";

// Keep the in-flight and successful connection across serverless calls and module reloads.
const mongooseGlobal = globalThis as typeof globalThis & {
  __bechedawMongoConnection?: Promise<typeof mongoose>;
};

export const connectDB = async (): Promise<typeof mongoose> => {
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing");
  }

  // Return the live singleton instead of opening another pool for this process.
  if (mongoose.connection.readyState === 1) return mongoose;
  // Share one pending attempt so concurrent cold-start requests wait for the same socket.
  if (mongoose.connection.readyState === 2 && mongooseGlobal.__bechedawMongoConnection) {
    return mongooseGlobal.__bechedawMongoConnection;
  }
  // Drop a resolved cache after disconnect so the next request can establish a fresh connection.
  if (mongooseGlobal.__bechedawMongoConnection) {
    delete mongooseGlobal.__bechedawMongoConnection;
  }

  let connectionPromise: Promise<typeof mongoose>;
  try {
    mongoose.set("strictQuery", true);
    // Fail fast instead of buffering forever when DB is unavailable.
    mongoose.set("bufferTimeoutMS", 10000);
    connectionPromise = mongoose.connect(env.DATABASE_URL, {
      autoIndex: env.NODE_ENV !== "production",
      serverSelectionTimeoutMS: 30000, // Allow slower DNS/TLS and server discovery to complete.
      connectTimeoutMS: 30000, // Allow the TCP/TLS socket more time to establish.
      family: 4, // Prefer IPv4 to avoid failed or delayed IPv6 routes in some deployments.
      socketTimeoutMS: 45000,
    });
  } catch (error) {
    // Clear the cache for synchronous driver errors before allowing a future retry.
    delete mongooseGlobal.__bechedawMongoConnection;
    const message = error instanceof Error ? error.message : "Unknown DB error";
    console.error(`[db] MongoDB connection failed: ${message}`);
    throw error;
  }

  const cachedPromise = connectionPromise.then((connection) => {
    console.log(`[db] MongoDB connected: ${connection.connection.host}`);
    return connection;
  }).catch((error: unknown) => {
    // Remove rejected attempts so a later serverless invocation can retry.
    delete mongooseGlobal.__bechedawMongoConnection;
    const message = error instanceof Error ? error.message : "Unknown DB error";
    console.error(`[db] MongoDB connection failed: ${message}`);
    throw error;
  });
  mongooseGlobal.__bechedawMongoConnection = cachedPromise;
  return cachedPromise;
};

export const disconnectDB = async (): Promise<void> => {
  try {
    await mongoose.disconnect();
  } finally {
    // Clear the successful promise because test and shutdown flows intentionally disconnect.
    delete mongooseGlobal.__bechedawMongoConnection;
  }
};
