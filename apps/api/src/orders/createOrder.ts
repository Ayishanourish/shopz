// Transactional order creation, called from the Stripe webhook handler.
//
// Why a transaction? We need to atomically:
//   1. Decrement stock for every line item (and FAIL if any item is short).
//   2. Create the Order + OrderItems.
//   3. Create the Payment row.
//   4. Clear the cart.
// Any partial failure must roll back, otherwise we'd ship a phantom order or
// double-charge a user.
//
// The "decrement with WHERE" pattern is the classic way to prevent overselling
// without explicit row locks: updateMany with `stock: { gte: quantity }` only
// updates if the constraint holds, and we check the row count.
import type { Prisma, PrismaClient } from '@prisma/client';

import { prisma } from '../db.js';

export class InsufficientStockError extends Error {
  constructor(public productId: string) {
    super(`Insufficient stock for product ${productId}`);
  }
}

interface CreateOrderArgs {
  userId: string;
  shippingAddress: object;
  cartId: string;
  items: {
    productId: string;
    quantity: number;
    nameSnapshot: string;
    priceCentsSnapshot: number;
  }[];
  totalCents: number;
  currency: string;
  payment: {
    provider: 'stripe';
    providerSessionId: string;
    providerPaymentIntentId?: string;
    status: string;
    amountCents: number;
  };
}

export async function createOrderFromCheckout(args: CreateOrderArgs) {
  return prisma.$transaction(async (tx) => {
    // 1. Decrement stock for each item. updateMany with a stock guard means
    //    we get count=0 if anything was insufficient — which we treat as a fatal
    //    transaction error and roll back.
    for (const item of args.items) {
      const result = await (tx as PrismaClient).product.updateMany({
        where: {
          id: item.productId,
          stock: { gte: item.quantity },
          isActive: true,
        },
        data: { stock: { decrement: item.quantity } },
      });
      if (result.count !== 1) {
        throw new InsufficientStockError(item.productId);
      }
    }

    // 2. Create the order with its items in one nested write.
    const order = await tx.order.create({
      data: {
        userId: args.userId,
        status: 'PAID',
        totalCents: args.totalCents,
        currency: args.currency,
        shippingAddressJson: args.shippingAddress as Prisma.InputJsonValue,
        items: {
          create: args.items.map((it) => ({
            productId: it.productId,
            productNameSnapshot: it.nameSnapshot,
            priceCentsSnapshot: it.priceCentsSnapshot,
            quantity: it.quantity,
          })),
        },
      },
      include: { items: true },
    });

    // 3. Record the payment.
    await tx.payment.create({
      data: {
        orderId: order.id,
        provider: args.payment.provider,
        providerSessionId: args.payment.providerSessionId,
        providerPaymentIntentId: args.payment.providerPaymentIntentId,
        status: args.payment.status,
        amountCents: args.payment.amountCents,
        currency: args.currency,
      },
    });

    // 4. Empty the cart. We delete cart items but keep the cart row itself
    //    so the user can keep shopping using the same cart.
    await tx.cartItem.deleteMany({ where: { cartId: args.cartId } });

    return order;
  });
}
