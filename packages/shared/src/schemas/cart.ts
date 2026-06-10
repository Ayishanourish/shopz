import { z } from 'zod';

// Cart line item — what the API returns. Includes a price snapshot so the
// frontend can render totals without a separate /products lookup.
export const CartItemSchema = z.object({
  id: z.string(),
  productId: z.string(),
  quantity: z.number().int().positive(),
  product: z.object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    priceCents: z.number().int().nonnegative(),
    currency: z.string().length(3),
    stock: z.number().int().nonnegative(),
    imageUrl: z.string().url().nullable(),
  }),
});
export type CartItem = z.infer<typeof CartItemSchema>;

export const CartSchema = z.object({
  id: z.string(),
  items: z.array(CartItemSchema),
  subtotalCents: z.number().int().nonnegative(),
  currency: z.string().length(3),
  itemCount: z.number().int().nonnegative(),
});
export type Cart = z.infer<typeof CartSchema>;

// Body shapes for write endpoints.
export const AddToCartSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive().max(99).default(1),
});
export type AddToCartInput = z.infer<typeof AddToCartSchema>;

export const UpdateCartItemSchema = z.object({
  quantity: z.number().int().nonnegative().max(99),
});
export type UpdateCartItemInput = z.infer<typeof UpdateCartItemSchema>;
