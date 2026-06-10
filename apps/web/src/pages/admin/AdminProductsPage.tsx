// Admin product list. Inactive products are dimmed but still listed.
import { formatMoney } from '@shopping-app/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { PrimaryButton } from '../../components/Field';
import { adminApi } from '../../lib/admin';

export function AdminProductsPage() {
  const productsQuery = useQuery({
    queryKey: ['admin', 'products'],
    queryFn: () => adminApi.listProducts(),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Products</h1>
        <Link to="/admin/products/new">
          <PrimaryButton>New product</PrimaryButton>
        </Link>
      </div>

      {productsQuery.isLoading && <p className="text-gray-500">Loading…</p>}
      {productsQuery.isError && <p className="text-red-700">Failed to load.</p>}

      {productsQuery.data && (
        <div className="overflow-x-auto rounded border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left">
              <tr>
                <th className="p-2"></th>
                <th className="p-2">Name</th>
                <th className="p-2">Category</th>
                <th className="p-2 text-right">Price</th>
                <th className="p-2 text-right">Stock</th>
                <th className="p-2 text-center">Images</th>
                <th className="p-2">Status</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {productsQuery.data.items.map((p) => (
                <tr key={p.id} className={p.isActive ? '' : 'opacity-50'}>
                  <td className="p-2 w-12">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt="" className="h-10 w-10 object-cover rounded" />
                    ) : (
                      <div className="h-10 w-10 rounded bg-gray-100" />
                    )}
                  </td>
                  <td className="p-2 font-medium">{p.name}</td>
                  <td className="p-2 text-gray-600">{p.category.name}</td>
                  <td className="p-2 text-right">
                    {formatMoney({ amount: p.priceCents, currency: p.currency })}
                  </td>
                  <td className="p-2 text-right">{p.stock}</td>
                  <td className="p-2 text-center">{p.imageCount}</td>
                  <td className="p-2">
                    <span
                      className={`rounded px-2 py-0.5 text-xs ${
                        p.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {p.isActive ? 'active' : 'inactive'}
                    </span>
                  </td>
                  <td className="p-2 text-right">
                    <Link to={`/admin/products/${p.id}`} className="text-sm underline">
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
