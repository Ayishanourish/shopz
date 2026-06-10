// One product tile in the listing grid. Clicking anywhere on the card
// navigates to the detail page — wraps a Link around the whole tile.
import { formatMoney } from '@shopping-app/shared';
import type { ProductSummary } from '@shopping-app/shared';
import { Link } from 'react-router-dom';

export function ProductCard({ product }: { product: ProductSummary }) {
  return (
    <Link
      to={`/products/${product.slug}`}
      className="group flex flex-col rounded border border-gray-200 bg-white overflow-hidden hover:border-gray-400 transition"
    >
      <div className="aspect-[4/3] bg-gray-100 overflow-hidden">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            // loading="lazy" defers offscreen images. decoding="async" doesn't
            // block layout. Both are no-effort wins for catalog pages.
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover group-hover:scale-105 transition"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm">
            no image
          </div>
        )}
      </div>
      <div className="p-3 flex-1 flex flex-col">
        <div className="text-xs text-gray-500">{product.category.name}</div>
        <div className="font-medium mt-0.5 line-clamp-2">{product.name}</div>
        <div className="mt-auto pt-2 flex items-center justify-between">
          <span className="font-semibold">
            {formatMoney({ amount: product.priceCents, currency: product.currency })}
          </span>
          {product.stock === 0 && <span className="text-xs text-red-600">Out of stock</span>}
        </div>
      </div>
    </Link>
  );
}
