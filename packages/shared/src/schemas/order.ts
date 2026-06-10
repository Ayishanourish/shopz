import { z } from 'zod';

export const OrderStatusSchema = z.enum(['PENDING', 'PAID', 'FULFILLED', 'CANCELLED', 'REFUNDED']);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

// Address as captured at checkout. Frozen — edits to the user's saved Address
// after the order won't update this snapshot.
export const ShippingAddressSchema = z.object({
  name: z.string().trim().min(1).max(100),
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1).max(100),
  region: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(1).max(20),
  country: z.string().trim().length(2).toUpperCase(),
});
export type ShippingAddress = z.infer<typeof ShippingAddressSchema>;

export const OrderItemSchema = z.object({
  id: z.string(),
  productId: z.string(),
  productNameSnapshot: z.string(),
  priceCentsSnapshot: z.number().int().nonnegative(),
  quantity: z.number().int().positive(),
});
export type OrderItem = z.infer<typeof OrderItemSchema>;

export const OrderSummarySchema = z.object({
  id: z.string(),
  status: OrderStatusSchema,
  totalCents: z.number().int().nonnegative(),
  currency: z.string().length(3),
  createdAt: z.string().datetime(),
  itemCount: z.number().int().nonnegative(),
});
export type OrderSummary = z.infer<typeof OrderSummarySchema>;

export const OrderDetailSchema = OrderSummarySchema.extend({
  items: z.array(OrderItemSchema),
  shippingAddress: ShippingAddressSchema,
});
export type OrderDetail = z.infer<typeof OrderDetailSchema>;

// POST /checkout/session body — checkout needs the shipping address inline.
export const StartCheckoutSchema = z.object({
  shippingAddress: ShippingAddressSchema,
});
export type StartCheckoutInput = z.infer<typeof StartCheckoutSchema>;

export const StartCheckoutResponseSchema = z.object({
  url: z.string().url(), // Stripe-hosted checkout URL — redirect to it.
  sessionId: z.string(),
});
export type StartCheckoutResponse = z.infer<typeof StartCheckoutResponseSchema>;
