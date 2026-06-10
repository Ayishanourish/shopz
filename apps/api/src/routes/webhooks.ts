// Stripe webhook handler.
//
// Three guarantees we MUST uphold:
//
//  1. Signature verification: only Stripe can deliver here. We use the raw
//     bytes (not parsed JSON) + Stripe-Signature header + STRIPE_WEBHOOK_SECRET.
//
//  2. Idempotency: Stripe retries on 5xx and may double-send on its own. We
//     INSERT a row into WebhookEvent (provider+eventId UNIQUE) and skip if a
//     row already exists. Even if our handler runs twice, the order is created once.
//
//  3. Always return 2xx for events we recognize, even if we no-op them. A 4xx
//     causes Stripe to mark the endpoint failing and retry up to 3 days. A 5xx
//     causes retries — useful for transient failures, dangerous for permanent ones.
//
// Raw-body access in Fastify: the global content-type parser captures the raw
// string on every JSON request and stores it on req.rawBody. The webhook route
// reads it from there. Slight overhead on other endpoints (negligible).
import type { FastifyInstance } from 'fastify';
import type Stripe from 'stripe';

import { prisma } from '../db.js';
import { env } from '../env.js';
import { createOrderFromCheckout, InsufficientStockError } from '../orders/createOrder.js';
import { stripe } from '../stripe.js';

declare module 'fastify' {
  interface FastifyRequest {
    rawBody?: string;
  }
}

export async function webhookRoutes(app: FastifyInstance) {
  app.post('/webhooks/stripe', async (req, reply) => {
    const sig = req.headers['stripe-signature'];
    if (typeof sig !== 'string' || !req.rawBody) {
      return reply.code(400).send({ error: 'Missing signature or body' });
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(req.rawBody, sig, env.STRIPE_WEBHOOK_SECRET);
    } catch (err) {
      req.log.warn({ err }, 'Stripe signature verification failed');
      // 400, NOT 5xx — Stripe should NOT retry an unverifiable payload.
      return reply.code(400).send({ error: 'Invalid signature' });
    }

    // Idempotency: try to insert. Unique constraint on (provider, eventId)
    // ensures duplicates collide and we exit early.
    try {
      await prisma.webhookEvent.create({
        data: {
          provider: 'stripe',
          eventId: event.id,
          type: event.type,
          payload: event as unknown as object,
        },
      });
    } catch {
      // Duplicate. Already processed (or in flight). Acknowledge and exit.
      req.log.info({ eventId: event.id }, 'Duplicate webhook event — skipping');
      return reply.code(200).send({ received: true, duplicate: true });
    }

    try {
      if (event.type === 'checkout.session.completed') {
        await handleCheckoutCompleted(event.data.object, req);
      }
      // Mark the event as fully processed so we can audit later.
      await prisma.webhookEvent.updateMany({
        where: { provider: 'stripe', eventId: event.id },
        data: { processedAt: new Date() },
      });
      return reply.code(200).send({ received: true });
    } catch (err) {
      // Failed to process. Stripe will retry. We keep the WebhookEvent row
      // (without processedAt) so you can inspect why later.
      req.log.error({ err, eventId: event.id }, 'webhook processing failed');
      // 5xx -> Stripe retries with backoff.
      return reply.code(500).send({ error: 'Processing failed' });
    }
  });
}

async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session,
  req: import('fastify').FastifyRequest,
): Promise<void> {
  // Pull the metadata we attached at session creation.
  const metadata = session.metadata ?? {};
  const userId = metadata.userId;
  const cartId = metadata.cartId;
  const addressB64 = metadata.shippingAddress;

  if (!userId || !cartId || !addressB64) {
    throw new Error('Missing metadata on checkout.session.completed');
  }

  const shippingAddress = JSON.parse(Buffer.from(addressB64, 'base64').toString('utf8'));

  // Re-read the cart at processing time. Two reasons:
  //   - Stripe may deliver the webhook hours later; the cart could be stale.
  //   - We need the price snapshot at order creation, not at session creation.
  // Stock decrement also happens here; if there's not enough stock anymore,
  // the order is NOT created — we'd then need to refund the user. (For this
  // demo, refund is a manual admin action; production would do it inline.)
  const cart = await prisma.cart.findUnique({
    where: { id: cartId },
    include: { items: { include: { product: true } } },
  });
  if (!cart || cart.items.length === 0) {
    throw new Error(`Cart ${cartId} empty or missing at processing time`);
  }

  const totalCents = cart.items.reduce((sum, it) => sum + it.product.priceCents * it.quantity, 0);
  const currency = cart.items[0]?.product.currency ?? 'USD';

  try {
    const order = await createOrderFromCheckout({
      userId,
      shippingAddress,
      cartId,
      items: cart.items.map((it) => ({
        productId: it.productId,
        quantity: it.quantity,
        nameSnapshot: it.product.name,
        priceCentsSnapshot: it.product.priceCents,
      })),
      totalCents,
      currency,
      payment: {
        provider: 'stripe',
        providerSessionId: session.id,
        providerPaymentIntentId:
          typeof session.payment_intent === 'string' ? session.payment_intent : undefined,
        status: session.payment_status ?? 'unknown',
        amountCents: session.amount_total ?? totalCents,
      },
    });
    req.log.info({ orderId: order.id, sessionId: session.id }, 'Order created from checkout');
  } catch (err) {
    if (err instanceof InsufficientStockError) {
      req.log.error({ err, sessionId: session.id }, 'OVERSOLD — refund required');
      // Production: trigger automatic refund via stripe.refunds.create() here.
    }
    throw err;
  }
}
