import { z } from "zod";
import { listingCreateSchema } from "./listing.validator";

// Test the listing creation schema
const testData = {
  title: "Test Listing",
  description: "This is a test listing",
  price: 100,
  categoryId: "invalid-category-id",
  condition: "new",
  location: "Test Location"
};

const result = listingCreateSchema.safeParse(testData);
console.log("Validation result:", result.error ? "FAILED" : "PASSED");
if (result.error) {
  console.log("Error details:", result.error.format());
}