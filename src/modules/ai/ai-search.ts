export interface SearchCategory {
  id: string;
  name: string;
}

export interface AssistantListingSearch {
  categoryId?: string;
  location?: string;
  minPrice?: number;
  maxPrice?: number;
  keywords: string[];
}

const SEARCH_STOP_WORDS = new Set([
  "a", "an", "and", "are", "around", "at", "available", "be", "best", "buy",
  "budget", "can", "cheap", "cheaper", "condition", "deal", "do", "find", "for", "good",
  "have", "i", "in", "is", "it", "looking", "me", "more", "near", "new", "of",
  "on", "or", "please", "price", "recommend", "show", "similar", "some", "something",
  "than", "the", "this", "to", "under", "used", "want", "what", "with", "options",
  "between",
  "alternatives", "suggestions", "category", "listing", "listings", "option",
  "lakh", "tk", "taka",
]);

const LOCATION_STOP_WORDS = new Set([
  "and", "around", "at", "below", "between", "budget", "cheap", "condition",
  "expensive", "for", "good", "in", "less", "me", "more", "nearby", "over",
  "price", "under", "with", "category", "listing", "listings",
]);

const amountPattern =
  "(?:৳\\s*|tk\\.?\\s*)?([\\d,\\u09e6-\\u09ef]+(?:\\.\\d+)?)\\s*(k|thousand|lakh)?";

const normalizeDigits = (value: string) =>
  value.replace(/[\u09e6-\u09ef]/g, (digit) =>
    String(digit.charCodeAt(0) - 0x09e6)
  );

const amountValue = (value: string, suffix?: string) => {
  const amount = Number(normalizeDigits(value).replace(/,/g, ""));
  const unit = suffix?.toLowerCase();
  const multiplier =
    unit === "k" || unit === "thousand" ? 1000 : unit === "lakh" ? 100000 : 1;
  return amount * multiplier;
};

const extractPriceRange = (question: string) => {
  const normalizedQuestion = normalizeDigits(question);
  const range = new RegExp(
    `\\b(?:between|from|budget(?: of| is)?)\\s*[:=]?\\s*${amountPattern}\\s*(?:and|to|-)\\s*${amountPattern}`,
    "i"
  ).exec(normalizedQuestion);
  if (range) {
    const first = amountValue(range[1], range[2]);
    const second = amountValue(range[3], range[4]);
    return { minPrice: Math.min(first, second), maxPrice: Math.max(first, second) };
  }

  const maximum = new RegExp(
    `\\b(?:under|below|less than|up to|at most|within|budget(?: of| is)?)\\s*[:=]?\\s*${amountPattern}`,
    "i"
  ).exec(normalizedQuestion);
  if (maximum) return { maxPrice: amountValue(maximum[1], maximum[2]) };

  const minimum = new RegExp(
    `\\b(?:over|above|more than|at least|min(?:imum)?)\\s*${amountPattern}`,
    "i"
  ).exec(normalizedQuestion);
  if (minimum) return { minPrice: amountValue(minimum[1], minimum[2]) };

  return {};
};

const extractLocation = (question: string, knownLocations: string[]) => {
  const normalizedQuestion = question.toLocaleLowerCase();
  const knownMatch = [...knownLocations]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .find((location) => {
      const escaped = location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "iu").test(
        normalizedQuestion
      );
    });
  if (knownMatch) return knownMatch;

  const match = /\b(?:in|near|around|at)\s+([\p{L}][\p{L} -]{1,39})/iu.exec(question);
  if (!match) return undefined;
  const words: string[] = [];
  for (const word of match[1].trim().split(/\s+/)) {
    if (LOCATION_STOP_WORDS.has(word.toLowerCase())) break;
    words.push(word);
  }
  const location = words.join(" ").trim();
  return location.length >= 2 ? location : undefined;
};

export const buildAssistantListingSearch = (
  question: string,
  categories: SearchCategory[],
  knownLocations: string[]
): AssistantListingSearch => {
  const normalizedQuestion = question.toLocaleLowerCase();
  const matchingCategory = [...categories]
    .sort((a, b) => b.name.length - a.name.length)
    .find((category) => {
      const escaped = category.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "iu").test(
        normalizedQuestion
      );
    });
  const location = extractLocation(question, knownLocations);
  const price = extractPriceRange(question);
  const excludedWords = new Set([
    ...SEARCH_STOP_WORDS,
    ...(matchingCategory?.name.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []),
    ...(location?.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []),
  ]);
  const keywords = [...new Set(
    (normalizeDigits(question.toLowerCase()).match(/[\p{L}\p{N}]{3,}/gu) ?? [])
      .filter(
        (word) =>
          !excludedWords.has(word) &&
          !/^\d+(?:k|thousand|lakh)?$/i.test(word)
      )
  )].slice(0, 8);

  return {
    ...(matchingCategory ? { categoryId: matchingCategory.id } : {}),
    ...(location ? { location } : {}),
    ...price,
    keywords,
  };
};

export const isAssistantListingSearchRequest = (question: string) =>
  /\b(find|show|recommend|suggest|search|looking for|want to buy|listing|listings|alternative|alternatives|option|options|available|have|shop)\b/i.test(
    question
  );
