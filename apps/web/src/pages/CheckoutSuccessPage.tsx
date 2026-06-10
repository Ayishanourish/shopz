// Lands here after Stripe redirects post-payment. The actual order is created
// by the WEBHOOK, not by this page — Stripe could redirect before the webhook
// fires, or the webhook could fail and the redirect still happens.
//
// We invalidate the cart cache so the empty cart appears in the nav.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

export function CheckoutSuccessPage() {
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const sessionId = params.get('session_id');

  useEffect(() => {
    // Refresh cart + orders on this page mount.
    void queryClient.invalidateQueries({ queryKey: ['cart'] });
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
  }, [queryClient]);

  return (
    <div className="space-y-3 max-w-md">
      <h1 className="text-2xl font-semibold">Payment received</h1>
      <p className="text-gray-700">
        Your order is being processed. It will appear in your order history shortly.
      </p>
      {sessionId && <p className="text-xs text-gray-500">Session: {sessionId}</p>}
      <div className="flex gap-3 pt-2">
        <Link to="/orders" className="rounded bg-gray-900 px-4 py-2 text-sm font-medium text-white">
          View orders
        </Link>
        <Link to="/products" className="rounded border px-4 py-2 text-sm">
          Keep shopping
        </Link>
      </div>
    </div>
  );
}
