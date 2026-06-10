// Admin category management. Inline create form + list with delete.
import { zodResolver } from '@hookform/resolvers/zod';
import { CreateCategorySchema, type CreateCategoryInput } from '@shopping-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

import { Field, FormError, Input, PrimaryButton } from '../../components/Field';
import { adminApi } from '../../lib/admin';
import { ApiError, api } from '../../lib/api';

export function AdminCategoriesPage() {
  const queryClient = useQueryClient();
  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => adminApi.listCategories(),
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateCategoryInput) =>
      api('/admin/categories', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api(`/admin/categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateCategoryInput>({
    resolver: zodResolver(CreateCategorySchema),
    defaultValues: { name: '', slug: '', description: '' },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Categories</h1>

      <form
        className="space-y-3 max-w-md"
        onSubmit={handleSubmit(async (data) => {
          await createMutation.mutateAsync(data);
          reset();
        })}
      >
        {createMutation.isError && (
          <FormError
            message={
              createMutation.error instanceof ApiError && createMutation.error.status === 409
                ? 'A category with that slug or name already exists.'
                : 'Failed to create.'
            }
          />
        )}
        <Field label="Name" error={errors.name?.message}>
          <Input type="text" {...register('name')} />
        </Field>
        <Field label="Slug (lowercase, dashes)" error={errors.slug?.message}>
          <Input type="text" {...register('slug')} />
        </Field>
        <Field label="Description (optional)" error={errors.description?.message}>
          <Input type="text" {...register('description')} />
        </Field>
        <PrimaryButton type="submit" disabled={isSubmitting || createMutation.isPending}>
          Create category
        </PrimaryButton>
      </form>

      <div>
        <h2 className="text-lg font-medium mb-2">Existing</h2>
        <ul className="divide-y divide-gray-100 rounded border border-gray-200">
          {categoriesQuery.data?.items.map((c) => (
            <li key={c.id} className="flex items-center justify-between p-3">
              <div>
                <div className="font-medium">{c.name}</div>
                <div className="text-xs text-gray-500">{c.slug}</div>
              </div>
              <button
                onClick={() => {
                  if (confirm(`Delete category "${c.name}"? Will fail if products reference it.`)) {
                    deleteMutation.mutate(c.id);
                  }
                }}
                className="text-sm text-red-700 underline"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
