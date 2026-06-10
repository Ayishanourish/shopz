import { useQuery } from '@tanstack/react-query';
import { Link, Route, Routes } from 'react-router-dom';

import { useAuth } from './auth/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { cartApi } from './lib/cart';
import { AccountPage } from './pages/AccountPage';
import { AdminCategoriesPage } from './pages/admin/AdminCategoriesPage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminProductFormPage } from './pages/admin/AdminProductFormPage';
import { AdminProductsPage } from './pages/admin/AdminProductsPage';
import { CartPage } from './pages/CartPage';
import { CheckoutCancelPage } from './pages/CheckoutCancelPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { CheckoutSuccessPage } from './pages/CheckoutSuccessPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ProductsPage } from './pages/ProductsPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SignupPage } from './pages/SignupPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';

// Top-level layout + routing. Public routes (login/signup/products) are open;
// /account is wrapped in <ProtectedRoute> which redirects anonymous users to /login.
export function App() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b">
        <nav className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="font-semibold">
            Shopping App
          </Link>
          <NavRight />
        </nav>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-4 py-8 w-full">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/products/:slug" element={<ProductDetailPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route
            path="/checkout"
            element={
              <ProtectedRoute>
                <CheckoutPage />
              </ProtectedRoute>
            }
          />
          <Route path="/checkout/success" element={<CheckoutSuccessPage />} />
          <Route path="/checkout/cancel" element={<CheckoutCancelPage />} />
          <Route
            path="/orders"
            element={
              <ProtectedRoute>
                <OrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/:id"
            element={
              <ProtectedRoute>
                <OrderDetailPage />
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route
            path="/account"
            element={
              <ProtectedRoute>
                <AccountPage />
              </ProtectedRoute>
            }
          />
          {/* Admin section — every nested route inherits the role gate */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute role="ADMIN">
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminProductsPage />} />
            <Route path="products" element={<AdminProductsPage />} />
            <Route path="products/new" element={<AdminProductFormPage />} />
            <Route path="products/:id" element={<AdminProductFormPage />} />
            <Route path="categories" element={<AdminCategoriesPage />} />
          </Route>
        </Routes>
      </main>

      <footer className="border-t py-6 text-center text-sm text-gray-500">
        &copy; {new Date().getFullYear()} Shopping App
      </footer>
    </div>
  );
}

function NavRight() {
  // Header changes based on auth state. While loading, render nothing rather
  // than flashing "Sign in" then swapping to the user's name.
  const { user, loading } = useAuth();
  // Cart query is shared with all pages — TanStack Query dedupes the request.
  // The badge here re-renders whenever any other component mutates the cart.
  const cartQuery = useQuery({
    queryKey: ['cart'],
    queryFn: () => cartApi.get(),
  });
  if (loading) return null;
  const itemCount = cartQuery.data?.itemCount ?? 0;
  return (
    <div className="flex gap-4 text-sm items-center">
      <Link to="/products">Products</Link>
      <Link to="/cart" className="relative">
        Cart
        {itemCount > 0 && (
          <span className="ml-1 inline-flex items-center justify-center rounded-full bg-gray-900 px-2 py-0.5 text-xs text-white">
            {itemCount}
          </span>
        )}
      </Link>
      {user && <Link to="/orders">Orders</Link>}
      {user?.role === 'ADMIN' && <Link to="/admin">Admin</Link>}
      {user ? <Link to="/account">{user.name}</Link> : <Link to="/login">Sign in</Link>}
    </div>
  );
}

function Home() {
  return (
    <section className="space-y-3">
      <h1 className="text-3xl font-semibold">Welcome</h1>
      <p className="text-gray-600">
        Browse the catalog. Cart and checkout land in the next phases.
      </p>
      <Link
        to="/products"
        className="inline-block rounded bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
      >
        Browse products
      </Link>
    </section>
  );
}
