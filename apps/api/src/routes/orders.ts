// Orders read endpoints. List + detail, scoped to the current user.
//
//   GET /orders         current user's order history
//   GET /orders/:id     single order (must belong to caller)
import type { OrderDetail, OrderSummary, ShippingAddress } from '@shopping-app/shared';
import type { FastifyInstance } from 'fastify';

import { requireAuth } from '../auth/middleware.js';
import { prisma } from '../db.js';

export async function orderRoutes(app: FastifyInstance) {
  app.get('/orders', { preHandler: requireAuth }, async (req, reply) => {
    const orders = await prisma.order.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      include: { items: { select: { quantity: true } } },
    });
    const items: OrderSummary[] = orders.map((o) => ({
      id: o.id,
      status: o.status,
      totalCents: o.totalCents,
      currency: o.currency,
      createdAt: o.createdAt.toISOString(),
      itemCount: o.items.reduce((n, it) => n + it.quantity, 0),
    }));
    return reply.send({ items });
  });

  app.get<{ Params: { id: string } }>(
    '/orders/:id',
    { preHandler: requireAuth },
    async (req, reply) => {
      const order = await prisma.order.findUnique({
        where: { id: req.params.id },
        include: { items: true },
      });
      if (!order) return reply.code(404).send({ error: 'Not found' });
      // Authorization: a user can only see their own orders. Admins use the
      // admin endpoints (added in a later cleanup) — we deliberately don't
      // grant admin read here so as not to special-case the response shape.
      if (order.userId !== req.user!.id) return reply.code(404).send({ error: 'Not found' });

      const detail: OrderDetail = {
        id: order.id,
        status: order.status,
        totalCents: order.totalCents,
        currency: order.currency,
        createdAt: order.createdAt.toISOString(),
        itemCount: order.items.reduce((n, it) => n + it.quantity, 0),
        items: order.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          productNameSnapshot: it.productNameSnapshot,
          priceCentsSnapshot: it.priceCentsSnapshot,
          quantity: it.quantity,
        })),
        shippingAddress: order.shippingAddressJson as unknown as ShippingAddress,
      };
      return reply.send(detail);
    },
  );
}
