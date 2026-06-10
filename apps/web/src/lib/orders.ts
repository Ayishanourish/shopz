import type { OrderDetail, OrderSummary } from '@shopping-app/shared';

import { api } from './api';

export const ordersApi = {
  list: () => api<{ items: OrderSummary[] }>('/orders'),
  get: (id: string) => api<OrderDetail>(`/orders/${id}`),
};
