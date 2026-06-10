// Catalog read endpoints.
//
//   GET /products             paginated list with search, filter, sort
//   GET /products/:slug       single product detail
//
// Both endpoints are PUBLIC — anyone can browse. They're also cacheable: we
// set Cache-Control headers so CloudFront / browser keep recent results.
//
// Query strategy:
//   - One Prisma query per request, no N+1.
//   - We `include` the category and primary image to build the summary.
//   - For pagination we use offset/limit. Fine at our scale; the schema has
//     indexes on (categoryId), (slug), (isActive, createdAt) so the planner
//     handles every combination cheaply.
import type { Prisma } from '@prisma/client';
import {
  ProductListQuerySchema,
  type ProductListResponse,
  type ProductDetail,
} from '@shopping-app/shared';
import type { FastifyInstance } from 'fastify';

import { prisma } from '../db.js';

export async function productRoutes(app: FastifyInstance) {
  // -------------------------------------------------------------------------
  // GET /products
  // -------------------------------------------------------------------------
  app.get('/products', async (req, reply) => {
    const parsed = ProductListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid query', details: parsed.error.flatten() });
    }
    const { q, category, minPrice, maxPrice, inStock, sort, page, pageSize } = parsed.data;

    // Build the WHERE clause incrementally. Only conditions the user actually
    // sent are added — Prisma doesn't add SQL for `undefined` fields.
    const where: Prisma.ProductWhereInput = {
      isActive: true,
      ...(category ? { category: { slug: category } } : {}),
      ...(typeof minPrice === 'number' ? { priceCents: { gte: minPrice } } : {}),
      ...(typeof maxPrice === 'number'
        ? { priceCents: { ...(minPrice ? { gte: minPrice } : {}), lte: maxPrice } }
        : {}),
      ...(inStock === true ? { stock: { gt: 0 } } : {}),
      // Postgres `mode: 'insensitive'` -> case-insensitive ILIKE. Trade-off:
      // ILIKE doesn't use a btree index without `pg_trgm`. For the demo's 30
      // products this is irrelevant; for 30,000 we'd switch to tsvector or
      // a dedicated search service in Phase 7.
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.ProductOrderByWithRelationInput =
      sort === 'price-asc'
        ? { priceCents: 'asc' }
        : sort === 'price-desc'
          ? { priceCents: 'desc' }
          : sort === 'name'
            ? { name: 'asc' }
            : { createdAt: 'desc' };

    // Two queries in parallel: paginated rows + total count for the response.
    // count() and findMany() share the WHERE so the planner caches the same plan.
    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          category: { select: { id: true, slug: true, name: true } },
          // position 0 = primary image. Take just one to keep the payload small.
          images: { orderBy: { position: 'asc' }, take: 1 },
        },
      }),
      prisma.product.count({ where }),
    ]);

    const response: ProductListResponse = {
      items: items.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        priceCents: p.priceCents,
        currency: p.currency,
        stock: p.stock,
        imageUrl: p.images[0]?.url ?? null,
        category: p.category,
      })),
      total,
      page,
      pageSize,
      pageCount: Math.ceil(total / pageSize),
    };

    // Cacheable for a short window: catalog pages are nearly identical for
    // every user. Tune as you like — short TTLs keep stock counts roughly fresh.
    void reply.header('Cache-Control', 'public, max-age=30, s-maxage=120');
    return reply.send(response);
  });

  // -------------------------------------------------------------------------
  // GET /products/:slug
  // -------------------------------------------------------------------------
  app.get<{ Params: { slug: string } }>('/products/:slug', async (req, reply) => {
    const product = await prisma.product.findUnique({
      where: { slug: req.params.slug },
      include: {
        category: { select: { id: true, slug: true, name: true } },
        images: { orderBy: { position: 'asc' } },
      },
    });
    if (!product || !product.isActive) {
      return reply.code(404).send({ error: 'Not found' });
    }

    const response: ProductDetail = {
      id: product.id,
      slug: product.slug,
      name: product.name,
      description: product.description,
      priceCents: product.priceCents,
      currency: product.currency,
      stock: product.stock,
      imageUrl: product.images[0]?.url ?? null,
      category: product.category,
      images: product.images.map((i) => ({
        id: i.id,
        url: i.url,
        altText: i.altText,
        position: i.position,
      })),
    };

    void reply.header('Cache-Control', 'public, max-age=60, s-maxage=300');
    return reply.send(response);
  });
}
