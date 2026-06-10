// Money is stored as integer "minor units" (cents for USD, pence for GBP, etc.).
// Why integer cents instead of `number` dollars?
//   - JS `number` is a 64-bit float. 0.1 + 0.2 !== 0.3 — fine for graphics, fatal for invoices.
//   - Storing 1999 (cents) is exact; storing 19.99 (dollars) is not.
//   - Every payment processor (Stripe, Adyen, etc.) speaks in minor units anyway.
// We always pair the amount with a currency code; never assume USD.

import { z } from 'zod';

/** ISO 4217 currency code, e.g. 'USD', 'GBP', 'EUR'. */
export const CurrencyCodeSchema = z
  .string()
  .length(3)
  .regex(/^[A-Z]{3}$/);
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

/** A monetary amount, always stored as integer minor units. */
export const MoneySchema = z.object({
  amount: z.number().int().nonnegative(),
  currency: CurrencyCodeSchema,
});
export type Money = z.infer<typeof MoneySchema>;

/**
 * Format a Money for display in the user's locale.
 * Uses Intl.NumberFormat — built into Node 20+ and every browser.
 *
 * formatMoney({ amount: 1999, currency: 'USD' }, 'en-US') -> "$19.99"
 * formatMoney({ amount: 1999, currency: 'EUR' }, 'de-DE') -> "19,99 €"
 */
export function formatMoney(money: Money, locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: money.currency,
  }).format(money.amount / 100);
}

/** Add two Money values. Throws if currencies differ — that's a real bug, not a roundable case. */
export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(`Cannot add ${a.currency} and ${b.currency}`);
  }
  return { amount: a.amount + b.amount, currency: a.currency };
}

/** Multiply a Money by an integer quantity (e.g. line item: price × qty). */
export function multiplyMoney(money: Money, quantity: number): Money {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new Error(`Quantity must be a non-negative integer, got ${quantity}`);
  }
  return { amount: money.amount * quantity, currency: money.currency };
}
