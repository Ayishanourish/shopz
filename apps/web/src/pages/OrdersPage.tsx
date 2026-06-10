import { formatMoney } from '@shopping-app/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { ordersApi } from '../lib/orders';

export function OrdersPage() {
  const ordersQuery = useQuery({ queryKey: ['orders'], queryFn: () => ordersApi.list() });

  if (ordersQuery.isLoading) return <p className="text-gray-500">Loading…</p>;

  const orders = ordersQuery.data?.items ?? [];
  if (orders.length === 0) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">Your orders</h1>
        <p className="text-gray-600">You haven't placed any orders yet.</p>
        <Link to="/products" className="underline">
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Your orders</h1>
      <table className="w-full text-sm border border-gray-200 rounded">
        <thead className="bg-gray-50 text-left">
          <tr>
            <th className="p-2">Order</th>
            <th className="p-2">Placed</th>
            <th className="p-2">Items</th>
            <th className="p-2 text-right">Total</th>
            <th className="p-2">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {orders.map((o) => (
            <tr key={o.id}>
              <td className="p-2">
                <Link to={`/orders/${o.id}`} className="underline">
                  {o.id.slice(0, 8)}
                </Link>
              </td>
              <td className="p-2 text-gray-600">{new Date(o.createdAt).toLocaleString()}</td>
              <td className="p-2">{o.itemCount}</td>
              <td className="p-2 text-right">
                {formatMoney({ amount: o.totalCents, currency: o.currency })}
              </td>
              <td className="p-2">
                <span className="rounded bg-gray-100 px-2 py-0.5 text-xs">{o.status}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
