// Cart endpoints. Work for both logged-in users and guests.
//
//   GET    /cart                  — current cart (creates one if needed)
//   POST   /cart/items            — add/increment item
//   PATCH  /cart/items/:id        — set quantity (0 deletes)
//   DELETE /cart/items/:id        — remove item
//   POST   /cart/merge            — merge guest cart after login (called by web)
//
// All endpoints use optionalAuth — both authed and guest are valid callers.
import { AddToCartSchema, UpdateCartItemSchema } from '@shopping-app/shared';
import type { FastifyInstance } from 'fastify';

import { optionalAuth, requireAuth } from '../auth/middleware.js';
import {
  GUEST_COOKIE,
  mergeGuestCartIntoUser,
  resolveCart,
  serializeCart,
} from '../cart/resolveCart.js';
import { prisma } from '../db.js';
import { requireSafeOrigin } from '../observability/originCheck.js';

export async function cartRoutes(app: FastifyInstance) {
  // Cart endpoints rely on cookies (guest_cart) and refresh-token cookies for
  // authed users. Defend cookie-based auth with an Origin check.
  app.addHook('preHandler', requireSafeOrigin);

  // ---- get current cart ----------------------------------------------------
  app.get('/cart', { preHandler: optionalAuth }, async (req, reply) => {
    const cart = await resolveCart(req, reply);
    return reply.send(serializeCart(cart));
  });

  // ---- add to cart ---------------------------------------------------------
  app.post('/cart/items', { preHandler: optionalAuth }, async (req, reply) => {
    const parsed = AddToCartSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid input' });

    const product = await prisma.product.findUnique({ where: { id: parsed.data.productId } });
    if (!product?.isActive) return reply.code(404).send({ error: 'Product not found' });

    const cart = await resolveCart(req, reply);

    // If the item already exists, increment quantity (capped at 99).
    const existing = cart.items.find((it) => it.productId === parsed.data.productId);
    if (existing) {
      const newQty = Math.min(99, existing.quantity + parsed.data.quantity);
      await prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: newQty },
      });
    } else {
      await prisma.cartItem.create({
        data: { cartId: cart.id, productId: parsed.data.productId, quantity: parsed.data.quantity },
      });
    }

    const refreshed = await resolveCart(req, reply);
    return reply.send(serializeCart(refreshed));
  });

  // ---- update quantity (0 = delete) ---------------------------------------
  app.patch<{ Params: { id: string } }>(
    '/cart/items/:id',
    { preHandler: optionalAuth },
    async (req, reply) => {
      const parsed = UpdateCartItemSchema.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Invalid input' });

      const cart = await resolveCart(req, reply);
      const item = cart.items.find((it) => it.id === req.params.id);
      // Item not in this cart? Treat as a 404 — don't leak existence of items
      // belonging to other carts.
      if (!item) return reply.code(404).send({ error: 'Not found' });

      if (parsed.data.quantity === 0) {
        await prisma.cartItem.delete({ where: { id: item.id } });
      } else {
        await prisma.cartItem.update({
          where: { id: item.id },
          data: { quantity: parsed.data.quantity },
        });
      }

      const refreshed = await resolveCart(req, reply);
      return reply.send(serializeCart(refreshed));
    },
  );

  // ---- remove item --------------------------------------------------------
  app.delete<{ Params: { id: string } }>(
    '/cart/items/:id',
    { preHandler: optionalAuth },
    async (req, reply) => {
      const cart = await resolveCart(req, reply);
      const item = cart.items.find((it) => it.id === req.params.id);
      if (!item) return reply.code(404).send({ error: 'Not found' });
      await prisma.cartItem.delete({ where: { id: item.id } });
      const refreshed = await resolveCart(req, reply);
      return reply.send(serializeCart(refreshed));
    },
  );

  // ---- merge guest cart on login (called by web after /auth/login) --------
  app.post('/cart/merge', { preHandler: requireAuth }, async (req, reply) => {
    const guestToken = req.cookies[GUEST_COOKIE];
    await mergeGuestCartIntoUser({ userId: req.user!.id, guestToken });
    // Clear the guest cookie so future requests use the user cart only.
    void reply.clearCookie(GUEST_COOKIE, { path: '/' });
    const cart = await resolveCart(req, reply);
    return reply.send(serializeCart(cart));
  });
}
