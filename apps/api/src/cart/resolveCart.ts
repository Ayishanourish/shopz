// Resolve the current request's cart, creating one if needed.
//
// Two flows:
//   - Logged-in user: cart keyed on userId. We always return that single cart.
//   - Guest: cart keyed on a random token stored in a `guest_cart` cookie.
//     If no cookie exists yet, we create a new cart + cookie and return it.
//
// On login, the merge() helper folds a guest cart into the user's cart.
import { randomBytes } from 'node:crypto';

import type { Prisma } from '@prisma/client';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { prisma } from '../db.js';
import { env } from '../env.js';

const GUEST_COOKIE = 'guest_cart';

const cartInclude = {
  items: {
    include: {
      product: {
        include: { images: { orderBy: { position: 'asc' as const }, take: 1 } },
      },
    },
  },
} as const satisfies Prisma.CartInclude;

export type CartWithItems = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

/** Find or create the current cart. Sets the guest cookie if needed. */
export async function resolveCart(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<CartWithItems> {
  if (req.user) {
    // Authed user: upsert the user's cart row.
    return prisma.cart.upsert({
      where: { userId: req.user.id },
      update: {},
      create: { userId: req.user.id },
      include: cartInclude,
    });
  }

  // Guest: the cookie identifies the cart.
  const existingToken = req.cookies[GUEST_COOKIE];
  if (existingToken) {
    const cart = await prisma.cart.findUnique({
      where: { guestToken: existingToken },
      include: cartInclude,
    });
    if (cart) return cart;
    // Cookie pointed at a deleted cart — create a fresh one below.
  }

  const guestToken = randomBytes(24).toString('hex');
  const cart = await prisma.cart.create({
    data: { guestToken },
    include: cartInclude,
  });

  void reply.setCookie(GUEST_COOKIE, guestToken, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });

  return cart;
}

/**
 * On login: if the request has a guest cart cookie AND the user just authed,
 * merge guest items into the user's cart. Items already in the user's cart
 * have their quantity summed (capped at 99). Then delete the guest cart.
 */
export async function mergeGuestCartIntoUser(args: {
  userId: string;
  guestToken: string | undefined;
}): Promise<void> {
  if (!args.guestToken) return;

  const guest = await prisma.cart.findUnique({
    where: { guestToken: args.guestToken },
    include: { items: true },
  });
  if (!guest || guest.items.length === 0) {
    if (guest) await prisma.cart.delete({ where: { id: guest.id } });
    return;
  }

  // Ensure the user's cart exists.
  const userCart = await prisma.cart.upsert({
    where: { userId: args.userId },
    update: {},
    create: { userId: args.userId },
    include: { items: true },
  });

  // Build a map of existing user cart items so we can sum quantities.
  const byProduct = new Map(userCart.items.map((it) => [it.productId, it]));

  // Run all upserts in a single transaction.
  await prisma.$transaction([
    ...guest.items.map((g) => {
      const existing = byProduct.get(g.productId);
      const newQty = Math.min(99, (existing?.quantity ?? 0) + g.quantity);
      if (existing) {
        return prisma.cartItem.update({
          where: { id: existing.id },
          data: { quantity: newQty },
        });
      }
      return prisma.cartItem.create({
        data: { cartId: userCart.id, productId: g.productId, quantity: newQty },
      });
    }),
    prisma.cart.delete({ where: { id: guest.id } }),
  ]);
}

/** Build the public Cart shape (matches @shopping-app/shared CartSchema). */
export function serializeCart(cart: CartWithItems) {
  const items = cart.items.map((it) => ({
    id: it.id,
    productId: it.productId,
    quantity: it.quantity,
    product: {
      id: it.product.id,
      slug: it.product.slug,
      name: it.product.name,
      priceCents: it.product.priceCents,
      currency: it.product.currency,
      stock: it.product.stock,
      imageUrl: it.product.images[0]?.url ?? null,
    },
  }));
  const subtotalCents = items.reduce((sum, it) => sum + it.product.priceCents * it.quantity, 0);
  return {
    id: cart.id,
    items,
    subtotalCents,
    currency: items[0]?.product.currency ?? 'USD',
    itemCount: items.reduce((n, it) => n + it.quantity, 0),
  };
}

export { GUEST_COOKIE };
