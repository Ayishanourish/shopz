// Golden-path smoke test. One spec, covers the journey:
//   1. Open the home page
//   2. Browse the catalog → see at least one product
//   3. Open a product detail page
//   4. Add to cart (as guest)
//   5. Log in as the seeded customer → guest cart merges
//   6. Visit /account → confirm logged-in state
//   7. Visit /cart → confirm item present
//   8. Click checkout → confirm we get to the shipping form (the actual Stripe
//      redirect is only verified up to the redirect URL — payment itself
//      requires real Stripe keys and is left out of automated e2e).
//
// Pre-requisites (documented in e2e/README.md):
//   - docker compose up -d
//   - pnpm db:seed (resets data so the test is deterministic)
//   - pnpm dev

import { test, expect } from '@playwright/test';

test.describe('smoke — golden path', () => {
  test('browse → add to cart → login → see merged cart', async ({ page }) => {
    // 1. Home page renders
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /welcome/i })).toBeVisible();

    // 2. Browse catalog
    await page
      .getByRole('link', { name: /products/i, exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/products/);
    // At least one product card visible (seed loads 30).
    const firstCard = page.locator('a[href^="/products/"]').nth(1); // [0] is the nav link
    await expect(firstCard).toBeVisible();

    // 3. Open product detail
    await firstCard.click();
    await expect(page).toHaveURL(/\/products\/[a-z0-9-]+/);
    await expect(page.getByRole('button', { name: /add to cart/i })).toBeVisible();

    // 4. Add to cart (as guest — no login yet)
    await page.getByRole('button', { name: /add to cart/i }).click();
    // The button label changes to "Added to cart".
    await expect(page.getByRole('button', { name: /added to cart/i })).toBeVisible();

    // 5. Log in as the seeded customer
    await page.getByRole('link', { name: /sign in/i }).click();
    await page.getByLabel(/email/i).fill('customer@example.com');
    await page.getByLabel(/password/i).fill('CustomerDemo1!');
    await page.getByRole('button', { name: /log in/i }).click();

    // 6. After login, nav shows the user's name instead of "Sign in"
    await expect(page.getByRole('link', { name: /demo customer/i })).toBeVisible();

    // 7. Cart now shows the item we added as a guest (merge fired)
    await page.getByRole('link', { name: /cart/i }).click();
    await expect(page).toHaveURL(/\/cart/);
    await expect(page.getByRole('heading', { name: /your cart/i })).toBeVisible();
    // At least one cart item row.
    await expect(page.locator('li').filter({ hasText: /qty/i }).first()).toBeVisible();

    // 8. Proceed to checkout takes us to the shipping form
    await page.getByRole('button', { name: /proceed to checkout/i }).click();
    await expect(page).toHaveURL(/\/checkout/);
    await expect(page.getByRole('heading', { name: /^checkout$/i })).toBeVisible();
    await expect(page.getByLabel(/full name/i)).toBeVisible();
    // Going further requires real Stripe keys; stop here.
  });

  test('admin can access /admin; customer cannot', async ({ page }) => {
    // Customer attempt — gets the "Access denied" view
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('customer@example.com');
    await page.getByLabel(/password/i).fill('CustomerDemo1!');
    await page.getByRole('button', { name: /log in/i }).click();
    await page.waitForURL(/\/$|\/account/);

    await page.goto('/admin');
    await expect(page.getByText(/access denied/i)).toBeVisible();

    // Sign out
    await page.goto('/account');
    await page.getByRole('button', { name: /log out/i }).click();

    // Admin login — sees the admin layout
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('admin@example.com');
    await page.getByLabel(/password/i).fill('AdminChangeMe1!');
    await page.getByRole('button', { name: /log in/i }).click();
    await page.waitForURL(/\/$|\/account/);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /products/i })).toBeVisible();
  });
});
