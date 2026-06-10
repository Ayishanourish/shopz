import { z } from 'zod';

// Catalog schemas — what the API returns and what the web consumes.
//
// Convention: list endpoints return PRODUCT SUMMARIES (cheap fields), and
// detail endpoints return the full product (all fields + images). This avoids
// shipping every product description in the listing payload.

export const ProductImageSchema = z.object({
  id: z.string(),
  url: z.string().url(),
  altText: z.string(),
  position: z.number().int().nonnegative(),
});
export type ProductImage = z.infer<typeof ProductImageSchema>;

export const ProductSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  priceCents: z.number().int().nonnegative(),
  currency: z.string().length(3),
  stock: z.number().int().nonnegative(),
  // Just the primary image for cards; detail view fetches all.
  imageUrl: z.string().url().nullable(),
  category: z.object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
  }),
});
export type ProductSummary = z.infer<typeof ProductSummarySchema>;

export const ProductDetailSchema = ProductSummarySchema.extend({
  description: z.string(),
  images: z.array(ProductImageSchema),
});
export type ProductDetail = z.infer<typeof ProductDetailSchema>;

// Query parameters for GET /products. Everything optional. Defaults applied
// on the server. Coerce because everything in URL search params is a string.
export const ProductListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(), // category slug
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  inStock: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  sort: z.enum(['newest', 'price-asc', 'price-desc', 'name']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(24),
});
export type ProductListQuery = z.infer<typeof ProductListQuerySchema>;

export const ProductListResponseSchema = z.object({
  items: z.array(ProductSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  pageCount: z.number().int().nonnegative(),
});
export type ProductListResponse = z.infer<typeof ProductListResponseSchema>;
