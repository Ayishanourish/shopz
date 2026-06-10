// Cart + checkout API client.
import type {
  AddToCartInput,
  Cart,
  StartCheckoutInput,
  StartCheckoutResponse,
  UpdateCartItemInput,
} from '@shopping-app/shared';

import { api } from './api';

export const cartApi = {
  // Cart works for guests too — `skipAuth: true` so a missing access token
  // doesn't trigger a (failing) refresh attempt that would 401 endlessly.
  get: () => api<Cart>('/cart', { skipAuth: true }),

  add: (input: AddToCartInput) =>
    api<Cart>('/cart/items', { method: 'POST', body: JSON.stringify(input), skipAuth: true }),

  update: (id: string, input: UpdateCartItemInput) =>
    api<Cart>(`/cart/items/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
      skipAuth: true,
    }),

  remove: (id: string) => api<Cart>(`/cart/items/${id}`, { method: 'DELETE', skipAuth: true }),

  // Called immediately after login to fold the guest cart into the user cart.
  merge: () => api<Cart>('/cart/merge', { method: 'POST' }),

  startCheckout: (input: StartCheckoutInput) =>
    api<StartCheckoutResponse>('/checkout/session', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
};
