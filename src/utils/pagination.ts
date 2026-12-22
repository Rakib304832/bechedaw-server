export interface PaginationOptions {
  page: number;
  limit: number;
  skip: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export const parsePagination = (
  page = 1,
  limit = 12
): PaginationOptions => ({
  page,
  limit,
  skip: (page - 1) * limit,
});

export const buildPaginationMeta = (
  total: number,
  options: PaginationOptions
): PaginationMeta => ({
  page: options.page,
  limit: options.limit,
  total,
  totalPages: Math.ceil(total / options.limit),
  hasNext: options.page * options.limit < total,
  hasPrev: options.page > 1,
});

export const escapeRegex = (input: string): string =>
  input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
