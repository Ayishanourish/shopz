// Cart page. Lists items, lets the user change quantities or remove items,
// and triggers checkout. Empty-cart state shows a CTA back to the catalog.
import { formatMoney } from '@shopping-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';
import { PrimaryButton } from '../components/Field';
import { cartApi } from '../lib/cart';

export function CartPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const cartQuery = useQuery({ queryKey: ['cart'], queryFn: () => cartApi.get() });

  const updateMutation = useMutation({
    mutationFn: ({ id, quantity }: { id: string; quantity: number }) =>
      cartApi.update(id, { quantity }),
    onSuccess: (cart) => queryClient.setQueryData(['cart'], cart),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => cartApi.remove(id),
    onSuccess: (cart) => queryClient.setQueryData(['cart'], cart),
  });

  const cart = cartQuery.data;

  if (cartQuery.isLoading) return <p className="text-gray-500">Loading…</p>;

  if (!cart || cart.items.length === 0) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">Your cart</h1>
        <p className="text-gray-600">Your cart is empty.</p>
        <Link
          to="/products"
          className="inline-block rounded bg-gray-900 px-4 py-2 text-sm font-medium text-white"
        >
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Your cart</h1>

      <ul className="divide-y divide-gray-200 rounded border border-gray-200">
        {cart.items.map((it) => (
          <li key={it.id} className="flex gap-4 p-3">
            <Link to={`/products/${it.product.slug}`} className="shrink-0">
              {it.product.imageUrl ? (
                <img
                  src={it.product.imageUrl}
                  alt={it.product.name}
                  className="h-20 w-20 rounded object-cover"
                />
              ) : (
                <div className="h-20 w-20 rounded bg-gray-100" />
              )}
            </Link>
            <div className="flex-1 min-w-0">
              <Link to={`/products/${it.product.slug}`} className="font-medium hover:underline">
                {it.product.name}
              </Link>
              <div className="text-sm text-gray-500">
                {formatMoney({ amount: it.product.priceCents, currency: it.product.currency })} each
              </div>
              <div className="mt-2 flex items-center gap-2">
                <label className="text-sm text-gray-600">Qty</label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, it.product.stock)}
                  value={it.quantity}
                  onChange={(e) => {
                    const q = parseInt(e.target.value, 10);
                    if (Number.isFinite(q) && q >= 1)
                      updateMutation.mutate({ id: it.id, quantity: q });
                  }}
                  className="w-20 rounded border border-gray-300 px-2 py-1 text-sm"
                />
                <button
                  onClick={() => removeMutation.mutate(it.id)}
                  className="text-sm text-red-700 underline"
                >
                  Remove
                </button>
              </div>
            </div>
            <div className="text-right font-medium whitespace-nowrap">
              {formatMoney({
                amount: it.product.priceCents * it.quantity,
                currency: it.product.currency,
              })}
            </div>
          </li>
        ))}
      </ul>

      <div className="flex items-end justify-between border-t pt-4">
        <div className="text-sm text-gray-600">Subtotal calculated server-side at checkout.</div>
        <div className="text-xl font-semibold">
          {formatMoney({ amount: cart.subtotalCents, currency: cart.currency })}
        </div>
      </div>

      <div className="flex justify-end">
        <PrimaryButton
          onClick={() =>
            user
              ? navigate('/checkout')
              : navigate('/login', { state: { from: { pathname: '/checkout' } } })
          }
        >
          {user ? 'Proceed to checkout' : 'Log in to checkout'}
        </PrimaryButton>
      </div>
    </div>
  );
}
