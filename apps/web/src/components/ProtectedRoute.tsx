// Wraps route elements that require auth. Used inside <Routes> like:
//
//   <Route path="/account" element={<ProtectedRoute><Account /></ProtectedRoute>} />
//
// Shows a loading state while we're still determining auth, redirects to
// /login otherwise.
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import { useAuth } from '../auth/AuthContext';

export function ProtectedRoute({
  children,
  role,
}: {
  children: ReactNode;
  /** Optional. Restrict to a specific role. */
  role?: 'ADMIN' | 'CUSTOMER';
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="p-8 text-gray-500">Loading…</div>;

  if (!user) {
    // Send the user to /login but remember where they wanted to go so we can
    // redirect back after a successful login.
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (role && user.role !== role) {
    return <div className="p-8 text-red-600">Access denied.</div>;
  }

  return <>{children}</>;
}
