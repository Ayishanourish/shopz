// Create-or-edit form. Routed at /admin/products/new and /admin/products/:id.
//
// One component handles both modes: if the URL has an id, we fetch existing
// data and PATCH on save; otherwise we POST.
import { zodResolver } from '@hookform/resolvers/zod';
import { CreateProductSchema, type CreateProductInput } from '@shopping-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';

import { Field, FormError, Input, PrimaryButton } from '../../components/Field';
import { ImageUpload } from '../../components/ImageUpload';
import { adminApi } from '../../lib/admin';
import { ApiError } from '../../lib/api';
import { catalogApi } from '../../lib/catalog';

export function AdminProductFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = id !== 'new' && id !== undefined;
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => catalogApi.listCategories(),
  });

  const productQuery = useQuery({
    queryKey: ['admin', 'product', id],
    queryFn: () => adminApi.getProduct(id!),
    enabled: !!isEdit,
  });

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateProductInput>({
    resolver: zodResolver(CreateProductSchema),
    defaultValues: {
      name: '',
      slug: '',
      description: '',
      priceCents: 0,
      currency: 'USD',
      stock: 0,
      categoryId: '',
      isActive: true,
    },
  });

  // When the existing product loads (edit mode), hydrate the form.
  useEffect(() => {
    const p = productQuery.data;
    if (!p) return;
    setValue('name', p.name);
    setValue('slug', p.slug);
    setValue('description', p.description);
    setValue('priceCents', p.priceCents);
    setValue('currency', p.currency);
    setValue('stock', p.stock);
    setValue('categoryId', p.categoryId);
    setValue('isActive', p.isActive);
  }, [productQuery.data, setValue]);

  const saveMutation = useMutation({
    mutationFn: async (data: CreateProductInput) => {
      return isEdit ? adminApi.updateProduct(id, data) : adminApi.createProduct(data);
    },
    onSuccess: async (saved) => {
      // Bust caches so list + detail reflect new data.
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      if (!isEdit) navigate(`/admin/products/${saved.id}`);
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: () => adminApi.deactivateProduct(id!),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      navigate('/admin/products');
    },
  });

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-semibold">{isEdit ? 'Edit product' : 'New product'}</h1>

      {saveMutation.isError && (
        <FormError
          message={
            saveMutation.error instanceof ApiError
              ? `Save failed (${saveMutation.error.status})`
              : 'Save failed'
          }
        />
      )}

      <form className="space-y-3" onSubmit={handleSubmit((data) => saveMutation.mutate(data))}>
        <Field label="Name" error={errors.name?.message}>
          <Input type="text" {...register('name')} />
        </Field>
        <Field label="Slug (lowercase, dashes)" error={errors.slug?.message}>
          <Input type="text" {...register('slug')} />
        </Field>
        <Field label="Description" error={errors.description?.message}>
          <textarea
            rows={5}
            {...register('description')}
            className="block w-full rounded border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price (cents)" error={errors.priceCents?.message}>
            <Input type="number" min={0} {...register('priceCents', { valueAsNumber: true })} />
          </Field>
          <Field label="Stock" error={errors.stock?.message}>
            <Input type="number" min={0} {...register('stock', { valueAsNumber: true })} />
          </Field>
        </div>
        <Field label="Category" error={errors.categoryId?.message}>
          <select
            {...register('categoryId')}
            className="block w-full rounded border border-gray-300 px-3 py-2 text-sm"
          >
            <option value="" disabled>
              Select…
            </option>
            {categoriesQuery.data?.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...register('isActive')} />
          Active (visible in catalog)
        </label>
        <div className="flex gap-2 pt-2">
          <PrimaryButton type="submit" disabled={isSubmitting || saveMutation.isPending}>
            {isEdit ? 'Save changes' : 'Create product'}
          </PrimaryButton>
          {isEdit && (
            <button
              type="button"
              onClick={() => {
                if (confirm('Deactivate this product? It will be hidden from the catalog.')) {
                  deactivateMutation.mutate();
                }
              }}
              className="rounded border border-red-300 px-4 py-2 text-sm text-red-700 hover:bg-red-50"
            >
              Deactivate
            </button>
          )}
        </div>
      </form>

      {/* Images section — only when editing an existing product */}
      {isEdit && productQuery.data && (
        <section className="space-y-3 border-t pt-6">
          <h2 className="text-lg font-medium">Images</h2>
          <div className="flex flex-wrap gap-2">
            {productQuery.data.images.map((img) => (
              <div key={img.id} className="relative">
                <img src={img.url} alt={img.altText} className="h-24 w-24 rounded object-cover" />
                <button
                  onClick={async () => {
                    if (!confirm('Delete this image?')) return;
                    await adminApi.deleteImage(img.id);
                    await queryClient.invalidateQueries({ queryKey: ['admin', 'product', id] });
                  }}
                  className="absolute -top-2 -right-2 rounded-full bg-white border border-gray-300 px-1 text-xs"
                  type="button"
                >
                  ✕
                </button>
              </div>
            ))}
            {productQuery.data.images.length === 0 && (
              <p className="text-sm text-gray-500">No images yet.</p>
            )}
          </div>
          <ImageUpload
            productId={productQuery.data.id}
            onUploaded={() => queryClient.invalidateQueries({ queryKey: ['admin', 'product', id] })}
          />
        </section>
      )}
    </div>
  );
}
