// Shipping address form -> POST /checkout/session -> redirect to Stripe.
//
// Why redirect via window.location instead of <Link>: Stripe Checkout is a
// hosted page on stripe.com. We don't navigate via React Router, we leave
// our app entirely. The back/cancel return uses success_url / cancel_url
// configured server-side.
import { zodResolver } from '@hookform/resolvers/zod';
import { ShippingAddressSchema, type ShippingAddress, formatMoney } from '@shopping-app/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Field, FormError, Input, PrimaryButton } from '../components/Field';
import { ApiError } from '../lib/api';
import { cartApi } from '../lib/cart';

export function CheckoutPage() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cartQuery = useQuery({ queryKey: ['cart'], queryFn: () => cartApi.get() });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ShippingAddress>({
    resolver: zodResolver(ShippingAddressSchema),
    defaultValues: { country: 'US' },
  });

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_18rem]">
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Checkout</h1>
        <FormError message={error ?? undefined} />
        <form
          className="space-y-3 max-w-md"
          onSubmit={handleSubmit(async (data) => {
            setError(null);
            setBusy(true);
            try {
              const res = await cartApi.startCheckout({ shippingAddress: data });
              window.location.href = res.url; // leave the SPA -> Stripe-hosted page
            } catch (err) {
              setBusy(false);
              if (err instanceof ApiError && err.status === 400) {
                setError('Your cart is empty or invalid.');
              } else {
                setError('Could not start checkout. Is Stripe configured?');
              }
            }
          })}
        >
          <Field label="Full name" error={errors.name?.message}>
            <Input type="text" autoComplete="name" {...register('name')} />
          </Field>
          <Field label="Address line 1" error={errors.line1?.message}>
            <Input type="text" autoComplete="address-line1" {...register('line1')} />
          </Field>
          <Field label="Address line 2 (optional)" error={errors.line2?.message}>
            <Input type="text" autoComplete="address-line2" {...register('line2')} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City" error={errors.city?.message}>
              <Input type="text" autoComplete="address-level2" {...register('city')} />
            </Field>
            <Field label="Region / State" error={errors.region?.message}>
              <Input type="text" autoComplete="address-level1" {...register('region')} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Postal code" error={errors.postalCode?.message}>
              <Input type="text" autoComplete="postal-code" {...register('postalCode')} />
            </Field>
            <Field label="Country (ISO-2)" error={errors.country?.message}>
              <Input type="text" autoComplete="country" maxLength={2} {...register('country')} />
            </Field>
          </div>
          <PrimaryButton type="submit" disabled={busy}>
            {busy ? 'Redirecting…' : 'Continue to payment'}
          </PrimaryButton>
        </form>
      </div>

      <aside className="rounded border border-gray-200 p-4 h-fit">
        <h2 className="font-medium mb-2">Order summary</h2>
        {cartQuery.data ? (
          <>
            <ul className="space-y-1 text-sm">
              {cartQuery.data.items.map((it) => (
                <li key={it.id} className="flex justify-between gap-2">
                  <span className="truncate">
                    {it.quantity}× {it.product.name}
                  </span>
                  <span>
                    {formatMoney({
                      amount: it.product.priceCents * it.quantity,
                      currency: it.product.currency,
                    })}
                  </span>
                </li>
              ))}
            </ul>
            <div className="border-t mt-3 pt-2 flex justify-between font-semibold">
              <span>Subtotal</span>
              <span>
                {formatMoney({
                  amount: cartQuery.data.subtotalCents,
                  currency: cartQuery.data.currency,
                })}
              </span>
            </div>
          </>
        ) : (
          <p className="text-sm text-gray-500">Loading…</p>
        )}
      </aside>
    </div>
  );
}
