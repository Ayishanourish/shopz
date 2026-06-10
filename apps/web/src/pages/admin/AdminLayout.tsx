// Admin shell: sidebar nav + main content via <Outlet />.
// Wrapped in <ProtectedRoute role="ADMIN"> at the route level (see App.tsx).
import { Link, Outlet, useLocation } from 'react-router-dom';

const NAV = [
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/categories', label: 'Categories' },
];

export function AdminLayout() {
  const { pathname } = useLocation();
  return (
    <div className="grid gap-6 md:grid-cols-[12rem_1fr]">
      <aside className="space-y-1">
        <div className="text-xs uppercase text-gray-500 mb-2">Admin</div>
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className={`block rounded px-2 py-1 text-sm ${
              pathname.startsWith(n.to) ? 'bg-gray-100 font-medium' : 'hover:bg-gray-50'
            }`}
          >
            {n.label}
          </Link>
        ))}
      </aside>
      <section>
        <Outlet />
      </section>
    </div>
  );
}
