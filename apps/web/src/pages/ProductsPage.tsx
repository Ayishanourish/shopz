// Products listing — search, filter by category, sort, paginate.
//
// State strategy: query string is the source of truth. The user can refresh,
// share a URL, or hit the back button and the page restores. We use
// useSearchParams (from react-router) for two-way binding.
//
// Data fetching: TanStack Query keyed on the query params. Two requests on
// load — products + categories. Categories are cached for 5 min by default.
import type { ProductListQuery } from '@shopping-app/shared';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';

import { ProductCard } from '../components/ProductCard';
import { catalogApi } from '../lib/catalog';

const SORT_OPTIONS: { value: ProductListQuery['sort']; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'name', label: 'Name (A-Z)' },
];

export function ProductsPage() {
  const [params, setParams] = useSearchParams();

  // Mirror query string into the API call. Defaults applied on the server.
  const query = {
    q: params.get('q') ?? undefined,
    category: params.get('category') ?? undefined,
    sort: (params.get('sort') as ProductListQuery['sort'] | null) ?? 'newest',
    page: Number(params.get('page') ?? '1'),
    pageSize: 24,
  };

  // useQuery dedupes identical fetches across components and caches the result.
  // The key array is what TanStack Query uses to identify this request.
  const productsQuery = useQuery({
    queryKey: ['products', query],
    queryFn: () => catalogApi.listProducts(query),
    // keepPreviousData makes pagination feel instant — the previous page stays
    // visible until the next page arrives, no flash of empty state.
    placeholderData: (prev) => prev,
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => catalogApi.listCategories(),
    staleTime: 5 * 60 * 1000,
  });

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '') next.delete(k);
      else next.set(k, v);
    }
    // Any filter change resets pagination — otherwise you'd land on page 7 of a
    // search that has 2 results and see an empty page.
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const data = productsQuery.data;

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
      {/* Sidebar filters */}
      <aside className="space-y-4 lg:sticky lg:top-4 self-start">
        <div>
          <label className="block text-sm font-medium text-gray-700">Search</label>
          <input
            type="search"
            defaultValue={query.q ?? ''}
            placeholder="Search products"
            // Update on Enter to avoid hammering the API on every keystroke.
            // For real-time search add a debounced controlled input later.
            onKeyDown={(e) => {
              if (e.key === 'Enter')
                update({ q: (e.target as HTMLInputElement).value || undefined });
            }}
            className="mt-1 block w-full rounded border border-gray-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <div className="text-sm font-medium text-gray-700 mb-1">Categories</div>
          <ul className="space-y-1 text-sm">
            <li>
              <button
                onClick={() => update({ category: undefined })}
                className={`w-full text-left rounded px-2 py-1 ${!query.category ? 'bg-gray-100 font-medium' : 'hover:bg-gray-50'}`}
              >
                All
              </button>
            </li>
            {categoriesQuery.data?.items.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => update({ category: c.slug })}
                  className={`w-full text-left rounded px-2 py-1 ${query.category === c.slug ? 'bg-gray-100 font-medium' : 'hover:bg-gray-50'}`}
                >
                  {c.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Main column */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-600">
            {data ? `${data.total} result${data.total === 1 ? '' : 's'}` : ' '}
          </div>
          <select
            value={query.sort}
            onChange={(e) => update({ sort: e.target.value })}
            className="rounded border border-gray-300 px-2 py-1 text-sm"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {productsQuery.isError && (
          <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            Failed to load products.
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data?.items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
          {data && data.items.length === 0 && (
            <p className="text-gray-500 col-span-full">No products match your filters.</p>
          )}
        </div>

        {/* Pagination */}
        {data && data.pageCount > 1 && (
          <div className="flex items-center justify-center gap-2 pt-4">
            <button
              disabled={query.page <= 1}
              onClick={() => update({ page: String(query.page - 1) })}
              className="rounded border px-3 py-1 text-sm disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm text-gray-600">
              Page {data.page} of {data.pageCount}
            </span>
            <button
              disabled={query.page >= data.pageCount}
              onClick={() => update({ page: String(query.page + 1) })}
              className="rounded border px-3 py-1 text-sm disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
