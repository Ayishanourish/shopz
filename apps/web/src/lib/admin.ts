// Admin API client. Every call hits an /admin/* endpoint that requires the
// caller to be logged in as ADMIN.
import type {
  CategoryListResponse,
  CreateProductInput,
  PresignUploadInput,
  PresignUploadResponse,
  RegisterProductImageInput,
  UpdateProductInput,
} from '@shopping-app/shared';

import { api } from './api';

export interface AdminProductSummary {
  id: string;
  slug: string;
  name: string;
  priceCents: number;
  currency: string;
  stock: number;
  isActive: boolean;
  imageUrl: string | null;
  imageCount: number;
  category: { id: string; slug: string; name: string };
  updatedAt: string;
}

export interface AdminProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  currency: string;
  stock: number;
  isActive: boolean;
  categoryId: string;
  category: { id: string; slug: string; name: string };
  images: { id: string; url: string; altText: string; position: number }[];
}

export const adminApi = {
  listProducts: () => api<{ items: AdminProductSummary[] }>('/admin/products'),
  getProduct: (id: string) => api<AdminProduct>(`/admin/products/${id}`),
  createProduct: (input: CreateProductInput) =>
    api<AdminProduct>('/admin/products', { method: 'POST', body: JSON.stringify(input) }),
  updateProduct: (id: string, input: UpdateProductInput) =>
    api<AdminProduct>(`/admin/products/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
  deactivateProduct: (id: string) =>
    api<{ message: string }>(`/admin/products/${id}`, { method: 'DELETE' }),

  listCategories: () => api<CategoryListResponse>('/categories'),

  presignUpload: (input: PresignUploadInput) =>
    api<PresignUploadResponse>('/admin/uploads/presign', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  registerImage: (input: RegisterProductImageInput) =>
    api<{ id: string; url: string }>('/admin/product-images', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  deleteImage: (id: string) =>
    api<{ message: string }>(`/admin/product-images/${id}`, { method: 'DELETE' }),
};

/**
 * Upload a file to S3/MinIO via a presigned URL. We do NOT include the
 * Authorization header on this PUT — the URL is already signed. Sending the
 * header would make S3 reject the request as "double-signed".
 */
export async function uploadFile(uploadUrl: string, file: File): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!res.ok) {
    throw new Error(`Upload failed: ${res.status}`);
  }
}
