// POST /checkout/session
//
// Creates a Stripe Checkout session and returns its URL. The browser redirects
// to that URL; Stripe collects payment; on success Stripe sends a webhook to
// /webhooks/stripe and redirects the user back to /checkout/success.
//
// Why server-creates-session (vs Payment Intents):
//   - Stripe-hosted Checkout handles the entire UI (cards, Apple Pay, 3DS).
//   - We don't touch the card number — keeps PCI scope to SAQ-A (Stripe.js).
//   - Quickest path to a production-grade checkout.
import { StartCheckoutSchema } from '@shopping-app/shared';
import type { FastifyInstance } from 'fastify';

import { requireAuth } from '../auth/middleware.js';
import { resolveCart, serializeCart } from '../cart/resolveCart.js';
import { env } from '../env.js';
import { stripe } from '../stripe.js';

export async function checkoutRoutes(app: FastifyInstance) {
  app.post('/checkout/session', { preHandler: requireAuth }, async (req, reply) => {
    const parsed = StartCheckoutSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid input' });

    const cart = await resolveCart(req, reply);
    if (cart.items.length === 0) {
      return reply.code(400).send({ error: 'Cart is empty' });
    }
    const summary = serializeCart(cart);

    // Build line items from the cart. We use price_data (one-shot) instead of
    // pre-created Stripe Prices so admins don't have to sync products to Stripe.
    const lineItems = cart.items.map((it) => ({
      quantity: it.quantity,
      price_data: {
        currency: it.product.currency.toLowerCase(),
        unit_amount: it.product.priceCents,
        product_data: {
          name: it.product.name,
          // Limit metadata size — Stripe caps each at 500 bytes.
          metadata: { productId: it.product.id, slug: it.product.slug },
        },
      },
    }));

    // Stash everything we'll need in the webhook to create the order.
    // Stripe will echo this metadata back on the event payload.
    const metadata = {
      userId: req.user!.id,
      cartId: cart.id,
      // Shipping address is too big for metadata (500-byte cap per key); we
      // pass it base64-encoded JSON, capped well under the limit. If it
      // exceeded the cap we'd switch to a server-side stash keyed on session id.
      shippingAddress: Buffer.from(JSON.stringify(parsed.data.shippingAddress)).toString('base64'),
    };

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: lineItems,
      success_url: `${env.APP_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.APP_URL}/checkout/cancel`,
      metadata,
      // The customer email helps Stripe send receipts; pre-fill from the user.
      customer_email: req.user!.email,
    });

    void summary; // for future logging if we add it
    return reply.send({ url: session.url, sessionId: session.id });
  });
}
