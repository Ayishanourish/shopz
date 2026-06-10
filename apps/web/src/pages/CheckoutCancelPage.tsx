import { Link } from 'react-router-dom';

export function CheckoutCancelPage() {
  return (
    <div className="space-y-3 max-w-md">
      <h1 className="text-2xl font-semibold">Checkout cancelled</h1>
      <p className="text-gray-700">No charge was made. Your cart is intact — try again any time.</p>
      <div className="flex gap-3 pt-2">
        <Link to="/cart" className="rounded bg-gray-900 px-4 py-2 text-sm font-medium text-white">
          Back to cart
        </Link>
        <Link to="/products" className="rounded border px-4 py-2 text-sm">
          Keep shopping
        </Link>
      </div>
    </div>
  );
}
