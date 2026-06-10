// Product detail. Image carousel + description + add-to-cart.
//
// Add-to-cart shows a placeholder alert for now — Phase 6 wires it to the
// real cart endpoints. The button is here today so the layout is settled.
import { formatMoney } from '@shopping-app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { PrimaryButton } from '../components/Field';
import { cartApi } from '../lib/cart';
import { catalogApi } from '../lib/catalog';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();

  const productQuery = useQuery({
    queryKey: ['product', slug],
    queryFn: () => catalogApi.getProduct(slug!),
    enabled: !!slug,
  });

  const addToCartMutation = useMutation({
    mutationFn: (productId: string) => cartApi.add({ productId, quantity: 1 }),
    // Optimistically updates the cart cache so the badge ticks up immediately.
    onSuccess: (cart) => queryClient.setQueryData(['cart'], cart),
  });

  const [activeIdx, setActiveIdx] = useState(0);

  if (productQuery.isLoading) return <p className="text-gray-500">Loading…</p>;
  if (productQuery.isError || !productQuery.data) {
    return (
      <div className="space-y-2">
        <p className="text-red-700">Product not found.</p>
        <Link to="/products" className="underline">
          Back to products
        </Link>
      </div>
    );
  }

  const p = productQuery.data;
  const activeImage = p.images[activeIdx] ?? p.images[0];
  const inStock = p.stock > 0;

  return (
    <div className="grid gap-8 md:grid-cols-2">
      {/* Gallery */}
      <div className="space-y-3">
        <div className="aspect-square bg-gray-100 rounded overflow-hidden">
          {activeImage ? (
            <img
              src={activeImage.url}
              alt={activeImage.altText || p.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400">
              no image
            </div>
          )}
        </div>
        {p.images.length > 1 && (
          <div className="flex gap-2">
            {p.images.map((img, i) => (
              <button
                key={img.id}
                onClick={() => setActiveIdx(i)}
                className={`h-16 w-16 rounded overflow-hidden border ${i === activeIdx ? 'border-gray-900' : 'border-gray-200'}`}
              >
                <img src={img.url} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Detail */}
      <div className="space-y-4">
        <div className="text-sm text-gray-500">
          <Link to={`/products?category=${p.category.slug}`} className="underline">
            {p.category.name}
          </Link>
        </div>
        <h1 className="text-3xl font-semibold">{p.name}</h1>
        <p className="text-2xl">{formatMoney({ amount: p.priceCents, currency: p.currency })}</p>
        <p className="text-gray-700 whitespace-pre-line">{p.description}</p>
        <p className={`text-sm ${inStock ? 'text-green-700' : 'text-red-700'}`}>
          {inStock ? `${p.stock} in stock` : 'Out of stock'}
        </p>
        <PrimaryButton
          disabled={!inStock || addToCartMutation.isPending}
          onClick={() => addToCartMutation.mutate(p.id)}
        >
          {addToCartMutation.isPending
            ? 'Adding…'
            : addToCartMutation.isSuccess
              ? 'Added to cart'
              : 'Add to cart'}
        </PrimaryButton>
        {addToCartMutation.isError && (
          <p className="text-sm text-red-700">Could not add to cart.</p>
        )}
      </div>
    </div>
  );
}
