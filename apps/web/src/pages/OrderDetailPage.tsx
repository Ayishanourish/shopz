import { formatMoney } from '@shopping-app/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';

import { ordersApi } from '../lib/orders';

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const orderQuery = useQuery({
    queryKey: ['order', id],
    queryFn: () => ordersApi.get(id!),
    enabled: !!id,
  });

  if (orderQuery.isLoading) return <p className="text-gray-500">Loading…</p>;
  if (!orderQuery.data) {
    return (
      <div className="space-y-2">
        <p className="text-red-700">Order not found.</p>
        <Link to="/orders" className="underline">
          Back to orders
        </Link>
      </div>
    );
  }

  const o = orderQuery.data;
  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">Order {o.id.slice(0, 8)}</h1>
        <span className="rounded bg-gray-100 px-2 py-0.5 text-sm">{o.status}</span>
      </div>
      <div className="text-sm text-gray-500">{new Date(o.createdAt).toLocaleString()}</div>

      <ul className="divide-y divide-gray-200 rounded border border-gray-200">
        {o.items.map((it) => (
          <li key={it.id} className="flex items-center justify-between p-3">
            <div>
              <div className="font-medium">{it.productNameSnapshot}</div>
              <div className="text-sm text-gray-500">
                {it.quantity} ×{' '}
                {formatMoney({ amount: it.priceCentsSnapshot, currency: o.currency })}
              </div>
            </div>
            <div className="font-medium">
              {formatMoney({ amount: it.priceCentsSnapshot * it.quantity, currency: o.currency })}
            </div>
          </li>
        ))}
      </ul>

      <div className="flex justify-between border-t pt-3 text-lg font-semibold">
        <span>Total</span>
        <span>{formatMoney({ amount: o.totalCents, currency: o.currency })}</span>
      </div>

      <section>
        <h2 className="font-medium mb-1">Shipping address</h2>
        <address className="not-italic text-sm text-gray-700">
          {o.shippingAddress.name}
          <br />
          {o.shippingAddress.line1}
          <br />
          {o.shippingAddress.line2 && (
            <>
              {o.shippingAddress.line2}
              <br />
            </>
          )}
          {o.shippingAddress.city}, {o.shippingAddress.region} {o.shippingAddress.postalCode}
          <br />
          {o.shippingAddress.country}
        </address>
      </section>
    </div>
  );
}
