import { z } from 'zod';

// Schemas for admin write endpoints. Shared with the web admin forms so that
// validation rules are identical client- and server-side.

export const CreateProductSchema = z.object({
  name: z.string().trim().min(1).max(200),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Lowercase letters, digits, and dashes only'),
  description: z.string().max(5000),
  // priceCents is the canonical money form. The form converts USD to cents
  // before sending to keep the API end-to-end integer-cents.
  priceCents: z.number().int().nonnegative(),
  currency: z.string().length(3).default('USD'),
  stock: z.number().int().nonnegative(),
  categoryId: z.string().min(1),
  isActive: z.boolean().default(true),
});
export type CreateProductInput = z.infer<typeof CreateProductSchema>;

// Update is the same shape, but every field is optional (PATCH semantics).
export const UpdateProductSchema = CreateProductSchema.partial();
export type UpdateProductInput = z.infer<typeof UpdateProductSchema>;

export const CreateCategorySchema = z.object({
  name: z.string().trim().min(1).max(100),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  description: z.string().max(500).optional(),
  parentId: z.string().nullable().optional(),
});
export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>;

export const UpdateCategorySchema = CreateCategorySchema.partial();
export type UpdateCategoryInput = z.infer<typeof UpdateCategorySchema>;

// Image upload presign request. We restrict content type up front — the
// presigned URL is signed for exactly this type, so the browser can't switch
// to text/html and serve a stored XSS later.
export const PresignUploadSchema = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  // Optional original filename — used only to suggest an extension; the key
  // is derived server-side from a random UUID for stability.
  filename: z.string().max(200).optional(),
});
export type PresignUploadInput = z.infer<typeof PresignUploadSchema>;

export const PresignUploadResponseSchema = z.object({
  uploadUrl: z.string().url(),
  publicUrl: z.string().url(),
  key: z.string(),
});
export type PresignUploadResponse = z.infer<typeof PresignUploadResponseSchema>;

// Once the browser has uploaded, it tells the API to register the image.
export const RegisterProductImageSchema = z.object({
  productId: z.string().min(1),
  url: z.string().url(),
  altText: z.string().max(200).default(''),
  position: z.number().int().nonnegative().default(0),
});
export type RegisterProductImageInput = z.infer<typeof RegisterProductImageSchema>;
