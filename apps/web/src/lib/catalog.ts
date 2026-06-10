// Catalog API client. Wraps the typed `api()` helper with concrete URL params.
// Lives separately from `lib/api.ts` (the transport) so the API surface is
// easy to scan in one file.
import type {
  CategoryListResponse,
  ProductDetail,
  ProductListQuery,
  ProductListResponse,
} from '@shopping-app/shared';

import { api } from './api';

export const catalogApi = {
  listProducts(query: Partial<ProductListQuery> = {}): Promise<ProductListResponse> {
    const params = new URLSearchParams();
    // Only add params that have values — keeps URLs readable + cache keys tight.
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === '') continue;
      params.set(k, String(v));
    }
    const qs = params.toString();
    return api<ProductListResponse>(`/products${qs ? `?${qs}` : ''}`, { skipAuth: true });
  },

  getProduct(slug: string): Promise<ProductDetail> {
    return api<ProductDetail>(`/products/${encodeURIComponent(slug)}`, { skipAuth: true });
  },

  listCategories(): Promise<CategoryListResponse> {
    return api<CategoryListResponse>(`/categories`, { skipAuth: true });
  },
};
