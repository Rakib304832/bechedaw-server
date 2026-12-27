const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  buildAssistantListingSearch,
  isAssistantListingSearchRequest,
} = require("../dist/modules/ai/ai-search");

const categories = [
  { id: "electronics-id", name: "Electronics" },
  { id: "home-id", name: "Home & Garden" },
];

test("assistant search extracts category, price range, location, and product terms", () => {
  const search = buildAssistantListingSearch(
    "Show Electronics listings near Dhanmondi between 5k and 15k",
    categories,
    ["Dhaka", "Dhanmondi"]
  );

  assert.deepEqual(search, {
    categoryId: "electronics-id",
    location: "Dhanmondi",
    minPrice: 5000,
    maxPrice: 15000,
    keywords: [],
  });
});

test("assistant search handles max budgets and Bengali numerals without searching the amount as a title word", () => {
  const search = buildAssistantListingSearch(
    "Find a laptop in Dhaka under ৳৫০,০০০",
    categories,
    ["Dhaka"]
  );

  assert.equal(search.location, "Dhaka");
  assert.equal(search.maxPrice, 50000);
  assert.deepEqual(search.keywords, ["laptop"]);
});

test("assistant search supports explicit budget ranges", () => {
  const search = buildAssistantListingSearch(
    "Find Electronics items in Dhaka, budget: 10k to 20k",
    categories,
    ["Dhaka"]
  );

  assert.equal(search.categoryId, "electronics-id");
  assert.equal(search.location, "Dhaka");
  assert.equal(search.minPrice, 10000);
  assert.equal(search.maxPrice, 20000);
});

test("assistant search recognizes request intent without treating general shopping advice as a search", () => {
  assert.equal(isAssistantListingSearchRequest("Please recommend a phone"), true);
  assert.equal(isAssistantListingSearchRequest("What should I check before buying?"), false);
});
