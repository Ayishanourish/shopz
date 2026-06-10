// Stripe SDK singleton. Pinned API version — Stripe rolls breaking changes
// behind versioned endpoints, and we want to know when we adopt a new one.
import Stripe from 'stripe';

import { env } from './env.js';

export const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  // Pin API version. Bump deliberately, after reading release notes.
  apiVersion: '2024-06-20',
  // Don't fail constructing the client when running with the dummy test key
  // used in CI; the actual API call will still fail and surface a clear error.
  typescript: true,
});
